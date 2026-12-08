import { isLinkedComponentInstance } from "../../public/editor-v2/core/component-instances.js";
import { MAX_PAGE_NODE_COUNT, MAX_PAGE_HIERARCHY_DEPTH, MAX_PAGE_CHILD_REFERENCE_COUNT } from "../../public/editor-v2/core/hierarchy-limits.js";

// Snapshot-sized keyset batches bound D1 response bytes, Worker JSON parsing
// and UI rendering. The client explicitly requests subsequent batches. The
// current-snapshot and recorded-revision reports never read private templates.
export const COMPONENT_USAGE_PAGE_LIMIT = 8;
export const COMPONENT_USAGE_HISTORY_LIMIT = 8;
export const COMPONENT_USAGE_SNAPSHOT_BYTES = 180_000;
export const COMPONENT_USAGE_PAGE_ID = /^[A-Za-z0-9_-]{1,120}$/;
const MAX_REVISION=2_147_483_647;
const record=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const safeLabel=(value:unknown,fallback:string)=>typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,160).trim()||fallback:fallback;
export type ComponentUsagePin={nodeId:string;name:string;revision:number;nested:boolean};
export type ComponentUsageSnapshot={complete:boolean;items:ComponentUsagePin[]};
export type ComponentUsagePage={pageId:string;title:string;slug:string;archived:boolean;draftVersion:number;publishedVersion:number|null;publishedState:'live'|'retained'|'none';draft:ComponentUsageSnapshot;published:ComponentUsageSnapshot};
export type ComponentUsageRow={id:string;title:string;slug:string;archivedAt:string|null;isPublished:number;draftVersion:number;publishedVersion:number|null;publishedPresent:number;draftJson:string|null;publishedJson:string|null};
const incomplete=():ComponentUsageSnapshot=>({complete:false,items:[]});
const empty=():ComponentUsageSnapshot=>({complete:true,items:[]});
const revision=(value:unknown,min:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=MAX_REVISION;

/** Inspect only the supplied row's reachable canonical Page Model. A pin is a
 * typed same-site node reference, not a string match against rich text, URLs,
 * arbitrary metadata, detached copies or other page maps. Legacy/unknown or
 * corrupted snapshots are explicitly reported incomplete instead of claiming
 * the absence of dependencies. No draft node payload escapes this scanner. */
export function inspectComponentUsageSnapshot(data:string|null,siteId:string,pageId:string,componentId:string):ComponentUsageSnapshot {
  if(typeof data!=='string'||new TextEncoder().encode(data).length>COMPONENT_USAGE_SNAPSHOT_BYTES)return incomplete();
  try{
    const document:unknown=JSON.parse(data);
    if(!record(document)||document.type!=='sanci-page-document'||document.schemaVersion!==1||
       (document.siteId!==undefined&&document.siteId!==siteId)||document.activePageId!==pageId||
       !record(document.pages)||Object.keys(document.pages).length!==1||!Object.hasOwn(document.pages,pageId))return incomplete();
    const page=document.pages[pageId];
    if(!record(page)||page.id!==pageId||typeof page.rootId!=='string'||!COMPONENT_USAGE_PAGE_ID.test(page.rootId)||!record(page.nodes))return incomplete();
    const nodes=page.nodes,ids=Object.keys(nodes);
    if(ids.length===0||ids.length>MAX_PAGE_NODE_COUNT)return incomplete();
    const visited=new Set<string>();const pending=[{id:page.rootId,parentId:null as string|null,depth:0,nested:false}];
    const items:ComponentUsagePin[]=[];let edges=0;
    while(pending.length){
      const {id,parentId,depth,nested}=pending.pop()!;
      if(!COMPONENT_USAGE_PAGE_ID.test(id)||visited.has(id)||depth>MAX_PAGE_HIERARCHY_DEPTH||!Object.hasOwn(nodes,id))return incomplete();
      const node=nodes[id];
      if(!record(node)||node.id!==id||node.parentId!==parentId||!Array.isArray(node.children)||
         typeof node.type!=='string'||(parentId===null?node.type!=='root':node.type==='root'))return incomplete();
      visited.add(id);edges+=node.children.length;if(edges>MAX_PAGE_CHILD_REFERENCE_COUNT)return incomplete();
      let linked=false;
      if(node.component!==undefined&&node.component!==null){
        // isLinkedComponentInstance is the canonical shared version/shape
        // check (including future compatible pins). Never trust a libraryId
        // from an arbitrary record or emit details for a foreign-site pin.
        if(!isLinkedComponentInstance(node)||!record(node.component)||node.component.siteId!==siteId||!revision(node.component.revision,1))return incomplete();
        linked=true;
        if(node.component.libraryId===componentId)items.push({nodeId:id,name:safeLabel(node.name,'Kapcsolt példány'),revision:node.component.revision,nested});
      }
      for(let index=node.children.length-1;index>=0;index--){const childId=node.children[index];if(typeof childId!=='string')return incomplete();pending.push({id:childId,parentId:id,depth:depth+1,nested:nested||linked});}
    }
    if(visited.size!==ids.length)return incomplete();
    return {complete:true,items};
  }catch{return incomplete();}
}

/** Return null on a corrupt row identity rather than producing a cursor that
 * can never advance. Page IDs are metadata/opaque locator keys, never URLs. */
export function inspectComponentUsagePage(row:ComponentUsageRow,siteId:string,componentId:string):ComponentUsagePage|null {
  if(typeof row.id!=='string'||!COMPONENT_USAGE_PAGE_ID.test(row.id)||typeof row.title!=='string'||typeof row.slug!=='string'||
     row.archivedAt!==null&&(typeof row.archivedAt!=='string'||!Number.isFinite(Date.parse(row.archivedAt)))||
     ![0,1].includes(row.isPublished)||![0,1].includes(row.publishedPresent)||!revision(row.draftVersion,0)||
     row.publishedVersion!==null&&!revision(row.publishedVersion,1))return null;
  const archived=row.archivedAt!==null;
  const live=row.isPublished===1&&!archived;
  const publishedState=live?'live':row.publishedPresent===1?'retained':'none';
  const published=row.publishedPresent===1?inspectComponentUsageSnapshot(row.publishedJson,siteId,row.id,componentId):live?incomplete():empty();
  return {pageId:row.id,title:safeLabel(row.title,'Névtelen oldal'),slug:safeLabel(row.slug,'—'),archived,draftVersion:row.draftVersion,publishedVersion:row.publishedVersion,publishedState,
    draft:inspectComponentUsageSnapshot(row.draftJson,siteId,row.id,componentId),published};
}

export type ComponentUsageRevisionRow={pageId:string;revisionId:string;version:number;title:string;slug:string;archivedAt:string|null;documentJson:string|null};
export type ComponentUsageRevision={pageId:string;version:number;title:string;slug:string;archived:boolean;snapshot:ComponentUsageSnapshot};
export type ComponentUsageHistoryCursor={pageId:string;version:number};
/** The row is an existing immutable save, not a reconstruction of current or
 * public content. Return only pin labels and identifiers; no author, note,
 * history document, former slug or arbitrary properties are exposed. */
export function inspectComponentUsageRevision(row:ComponentUsageRevisionRow,siteId:string,componentId:string):ComponentUsageRevision|null {
  if(typeof row.pageId!=='string'||!COMPONENT_USAGE_PAGE_ID.test(row.pageId)||typeof row.revisionId!=='string'||!COMPONENT_USAGE_PAGE_ID.test(row.revisionId)||!revision(row.version,1)||
     typeof row.title!=='string'||typeof row.slug!=='string'||row.archivedAt!==null&&(typeof row.archivedAt!=='string'||!Number.isFinite(Date.parse(row.archivedAt))))return null;
  return {pageId:row.pageId,version:row.version,title:safeLabel(row.title,'Névtelen oldal'),slug:safeLabel(row.slug,'—'),archived:row.archivedAt!==null,
    snapshot:inspectComponentUsageSnapshot(row.documentJson,siteId,row.pageId,componentId)};
}
