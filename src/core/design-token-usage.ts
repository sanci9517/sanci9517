import {AUTHORED_BREAKPOINTS_READY,authoredBreakpointReadReady,hasAuthoredBreakpointData,verifiedAuthoredBreakpointContext} from './authored-breakpoint-security.ts';
import {compileAuthoredBreakpointRegistry,type CompiledAuthoredBreakpoints} from '../../public/editor-v2/core/authored-breakpoint-registry.js';
import { TOKEN_SPECS, compatibleTokens, parseTokenReference } from '../../public/editor-v2/core/design-tokens.js';
import { isLinkedComponentInstance, validateStoredLibrarySnapshot } from '../../public/editor-v2/core/component-instances.js';
import { MAX_PAGE_NODE_COUNT, MAX_PAGE_HIERARCHY_DEPTH, MAX_PAGE_CHILD_REFERENCE_COUNT } from '../../public/editor-v2/core/hierarchy-limits.js';
import { STATE_IDS } from '../../public/editor-v2/core/state-styles.js';
import type { Env } from '../types/env';

// One read-only SQL snapshot: explicit limits, no partial counts, no raw model
// returned to the browser. Templates are only those visible to this actor.
export const TOKEN_USAGE_LIMITS={snapshots:120,bytes:4*1024*1024,snapshotBytes:200_000,references:500} as const;
const idPattern=/^[A-Za-z0-9_-]{1,160}$/;
const fieldPattern=/^[A-Za-z][A-Za-z0-9]{0,80}$/;
const devices=['desktop','tablet','mobile'];
const states=new Set<string>([...STATE_IDS,'focus']);
const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const validId=(v:unknown):v is string=>typeof v==='string'&&idPattern.test(v);
const revision=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=2147483647;
const safeLabel=(v:unknown)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,160).trim()||'Névtelen':'Névtelen';
export const isUsageToken=(v:unknown):v is string=>typeof v==='string'&&v!=='motion.policy'&&Object.hasOwn(TOKEN_SPECS,v);
type SourceKind='page-draft'|'page-public'|'component'|'template';
type SourceState='current'|'published'|'retained'|'archived';
export type TokenUsageSource={kind:SourceKind;state:SourceState;sourceId:string;label:string;revision:number};
export type TokenUsageReference=TokenUsageSource&{nodeId:string;field:string;linkedInstance:boolean};
type SnapshotRow={kind:SourceKind;state:SourceState;sourceId:string;label:string;revision:number;schemaVersion:number|null;templateVersion:number|null;data:string|null};
const invalid=()=>{throw new Error('TOKEN_USAGE_INCOMPLETE')};
function scanStyle(value:unknown,base:string,nodeId:string,linkedInstance:boolean,token:string,source:TokenUsageSource,out:TokenUsageReference[]){
  if(!record(value))return invalid();
  for(const [field,item] of Object.entries(value)){
    if(!fieldPattern.test(field)||!(item===null||typeof item==='string'||typeof item==='number'&&Number.isFinite(item)))return invalid();
    if(typeof item!=='string')continue;
    const found=parseTokenReference(item);
    // Unknown or malformed site token syntax must not be reported as absence.
    if(!found){if(/var\s*\(\s*--creator-/i.test(item))return invalid();continue;}
    if(!compatibleTokens({key:field}).includes(found))return invalid();
    if(found===token){if(out.length>=TOKEN_USAGE_LIMITS.references)return invalid();out.push({...source,nodeId,field:base+'.'+field,linkedInstance});}
  }
}
function scanNodes(nodes:unknown,rootId:unknown,siteId:string,component:boolean,token:string,source:TokenUsageSource,out:TokenUsageReference[],registry?:CompiledAuthoredBreakpoints){
  const scopes=registry?.ids??devices;
  if(!record(nodes)||!validId(rootId))return invalid();
  const ids=Object.keys(nodes);if(!ids.length||ids.length>MAX_PAGE_NODE_COUNT)return invalid();
  const visited=new Set<string>(),pending=[{id:rootId,parent:null as string|null,depth:0,linked:false}];let edges=0;
  while(pending.length){
    const {id,parent,depth,linked}=pending.pop()!;
    if(!validId(id)||visited.has(id)||depth>MAX_PAGE_HIERARCHY_DEPTH||!Object.hasOwn(nodes,id))return invalid();
    const node=nodes[id];
    if(!record(node)||node.id!==id||node.parentId!==parent||!Array.isArray(node.children)||typeof node.type!=='string'||(component?node.type==='root':parent===null?node.type!=='root':node.type==='root'))return invalid();
    visited.add(id);edges+=node.children.length;if(edges>MAX_PAGE_CHILD_REFERENCE_COUNT)return invalid();
    let nested=linked;
    if(node.component!==null&&node.component!==undefined){if(component||!isLinkedComponentInstance(node)||!record(node.component)||node.component.siteId!==siteId)return invalid();nested=true;}
    scanStyle(node.style,'style',id,nested,token,source,out);
    if(!record(node.responsive)||Object.keys(node.responsive).some(key=>!scopes.includes(key)))return invalid();
    for(const device of scopes)if(Object.hasOwn(node.responsive,device)||!registry)scanStyle(node.responsive[device],'responsive.'+device,id,nested,token,source,out);
    if(!record(node.states))return invalid();
    for(const [state,styles] of Object.entries(node.states)){
      if(!states.has(state)||!record(styles))return invalid();
      for(const [key,value] of Object.entries(styles)){
        if(scopes.includes(key))scanStyle(value,'states.'+state+'.'+key,id,nested,token,source,out);
        else scanStyle({[key]:value},'states.'+state,id,nested,token,source,out);
      }
    }
    for(let i=node.children.length-1;i>=0;i--){const child=node.children[i];if(!validId(child))return invalid();pending.push({id:child,parent:id,depth:depth+1,linked:nested});}
  }
  if(visited.size!==ids.length)return invalid();
}
function scanDocument(document:unknown,siteId:string,pageId:string|null,source:TokenUsageSource,token:string,out:TokenUsageReference[],allowLocalAuthored=false){
  if(!record(document)||document.type!=='sanci-page-document'||document.schemaVersion!==1||document.siteId!==siteId||!validId(document.activePageId)||pageId!==null&&document.activePageId!==pageId||!record(document.pages)||Object.keys(document.pages).length!==1||!Object.hasOwn(document.pages,document.activePageId))return invalid();
  const page=document.pages[document.activePageId];if(!record(page)||page.id!==document.activePageId)return invalid();
  let registry:CompiledAuthoredBreakpoints|undefined;
  if(hasAuthoredBreakpointData(document,document.activePageId)){
    if(!authoredBreakpointReadReady()&&!allowLocalAuthored)return invalid();
    if(pageId!==null&&(document.revision!==source.revision||page.revision!==source.revision))return invalid();
    registry=verifiedAuthoredBreakpointContext(document,document.activePageId,siteId);if(!registry)return invalid();
  }
  scanNodes(page.nodes,page.rootId,siteId,false,token,source,out,registry);
}
export function inspectTokenUsageSnapshot(row:SnapshotRow,siteId:string,token:string,allowLocalAuthored=false):TokenUsageReference[]{
  if(!isUsageToken(token)||!validId(row.sourceId)||!revision(row.revision,row.kind==='page-draft'?0:1)||typeof row.label!=='string'||typeof row.data!=='string'||new TextEncoder().encode(row.data).length>TOKEN_USAGE_LIMITS.snapshotBytes)return invalid();
  const source:TokenUsageSource={kind:row.kind,state:row.state,sourceId:row.sourceId,label:safeLabel(row.label),revision:row.revision},out:TokenUsageReference[]=[];
  const value:unknown=JSON.parse(row.data);
  if(row.kind==='component'){
    if(!['current','archived'].includes(row.state))return invalid();
    const snapshot=validateStoredLibrarySnapshot(value,siteId,authoredBreakpointReadReady()||allowLocalAuthored);if(snapshot.name!==row.label)return invalid();
    const registry=snapshot.version===2?compileAuthoredBreakpointRegistry(snapshot.clipboard.registry):undefined;scanNodes(snapshot.clipboard.nodes,snapshot.clipboard.rootIds[0],siteId,true,token,source,out,registry);
  }else if(row.kind==='template'){
    if(!['current','archived'].includes(row.state)||!record(value)||value.siteId!==siteId||value.schemaVersion!==row.schemaVersion||value.templateVersion!==row.templateVersion||row.schemaVersion!==1||!revision(row.templateVersion,1)||!record(value.document)||value.document.siteId!==siteId)return invalid();
    scanDocument(value.document,siteId,null,source,token,out,allowLocalAuthored);
  }else if(row.kind==='page-draft'||row.kind==='page-public'){
    if(!(row.kind==='page-draft'?['current','archived']:['published','retained']).includes(row.state))return invalid();
    scanDocument(value,siteId,row.sourceId,source,token,out,allowLocalAuthored);
  }else return invalid();
  return out;
}
export async function readTokenUsage(env:Env,siteId:string,actorId:string,token:string,presentationRevision:number,fence:{sql:string;args:string[]}){
  const limits=TOKEN_USAGE_LIMITS;
  const rows=await env.DB.prepare(`WITH granted AS (SELECT 1 WHERE ${fence.sql}), rawSnapshots AS (
    SELECT 'page-draft' kind,CASE WHEN archived_at IS NULL THEN 'current' ELSE 'archived' END state,p.id sourceId,p.title label,
      COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=p.id),0) revision,NULL schemaVersion,NULL templateVersion,
      CASE WHEN NOT EXISTS(SELECT 1 FROM editor_revisions WHERE page_id=p.id) OR EXISTS(SELECT 1 FROM editor_revisions er WHERE er.page_id=p.id AND er.version=(SELECT MAX(version) FROM editor_revisions WHERE page_id=p.id) AND er.document_json=p.content_json) THEN p.content_json ELSE NULL END data
    FROM pages p WHERE p.site_id=? AND EXISTS(SELECT 1 FROM granted)
    UNION ALL SELECT 'page-public',CASE WHEN is_published=1 AND archived_at IS NULL THEN 'published' ELSE 'retained' END,p.id,COALESCE(p.published_title,'Megőrzött oldal'),
      (SELECT version FROM editor_revisions WHERE page_id=p.id AND id=p.published_revision_id),NULL,NULL,
      CASE WHEN EXISTS(SELECT 1 FROM editor_revisions er WHERE er.page_id=p.id AND er.id=p.published_revision_id AND er.document_json=p.published_content_json) THEN p.published_content_json ELSE NULL END
    FROM pages p WHERE p.site_id=? AND (p.published_content_json IS NOT NULL OR p.is_published=1 OR p.published_revision_id IS NOT NULL) AND EXISTS(SELECT 1 FROM granted)
    UNION ALL SELECT 'component',CASE WHEN archived_at IS NULL THEN 'current' ELSE 'archived' END,id,name,revision,NULL,NULL,component_json
    FROM editor_components WHERE site_id=? AND EXISTS(SELECT 1 FROM granted)
    UNION ALL SELECT 'template',CASE WHEN archived_at IS NULL THEN 'current' ELSE 'archived' END,id,name,revision,schema_version,template_version,template_json
    FROM editor_templates WHERE site_id=? AND (visibility_scope='site' OR (visibility_scope='user' AND owner_user_id=?)) AND EXISTS(SELECT 1 FROM granted)
  ), snapshots AS (SELECT * FROM rawSnapshots LIMIT 121), stats AS (SELECT COUNT(*) count,COALESCE(SUM(length(CAST(data AS BLOB))),0) bytes,COALESCE(MAX(length(CAST(data AS BLOB))),0) largest,SUM(CASE WHEN data IS NULL THEN 1 ELSE 0 END) missing FROM snapshots)
  SELECT 'summary' kind,NULL state,NULL sourceId,NULL label,NULL revision,NULL schemaVersion,NULL templateVersion,NULL data,count,bytes,largest,COALESCE(missing,0) missing,EXISTS(SELECT 1 FROM granted) allowed,strftime('%Y-%m-%dT%H:%M:%fZ','now') sampledAt FROM stats
  UNION ALL SELECT kind,state,sourceId,label,revision,schemaVersion,templateVersion,data,NULL,NULL,NULL,NULL,NULL,NULL FROM snapshots WHERE EXISTS(SELECT 1 FROM stats WHERE count<=? AND bytes<=? AND largest<=? AND COALESCE(missing,0)=0)`).bind(...fence.args,siteId,siteId,siteId,siteId,actorId,limits.snapshots,limits.bytes,limits.snapshotBytes).all<SnapshotRow&{count:number;bytes:number;largest:number;missing:number;allowed:number;sampledAt:string}>();
  const [head,...snapshots]=rows.results;
  if(!head||String(head.kind)!=='summary'||head.allowed!==1)throw new Error('TOKEN_USAGE_DENIED');
  if(!Number.isSafeInteger(head.count)||head.count<0||head.count!==snapshots.length||head.count>limits.snapshots||head.bytes>limits.bytes||head.largest>limits.snapshotBytes||head.missing!==0||typeof head.sampledAt!=='string'||!Number.isFinite(Date.parse(head.sampledAt)))return invalid();
  const references:TokenUsageReference[]=[],seen=new Set<string>(),snapshotCounts:Record<string,number>={};
  for(const row of snapshots){const key=row.kind+':'+row.sourceId;if(seen.has(key))return invalid();seen.add(key);const hits=inspectTokenUsageSnapshot(row,siteId,token);if(references.length+hits.length>limits.references)return invalid();references.push(...hits);const group=row.kind+':'+row.state;snapshotCounts[group]=(snapshotCounts[group]??0)+1;}
  references.sort((a,b)=>a.kind.localeCompare(b.kind)||a.sourceId.localeCompare(b.sourceId)||a.nodeId.localeCompare(b.nodeId)||a.field.localeCompare(b.field));
  return {siteId,token,presentationRevision,sampledAt:head.sampledAt,complete:true,scope:'current-saved-visible-snapshots',snapshotCount:head.count,snapshotCounts,references};
}
