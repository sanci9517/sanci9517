import {compileAuthoredBreakpointRegistry,type CompiledAuthoredBreakpoints} from '../../public/editor-v2/core/authored-breakpoint-registry.js';
import {inspectAuthoredBreakpointPage} from '../../public/editor-v2/core/authored-breakpoint-page-review.js';
import {hasExcessPageNodes,MAX_PAGE_CHILD_REFERENCE_COUNT} from '../../public/editor-v2/core/hierarchy-limits.js';
import {isVisibleOnDevice} from '../../public/editor-v2/core/visibility.js';
import {hasPublicNodeCapability} from '../../public/editor-v2/core/capability-matrix.js';
import {isLeafType} from '../../public/editor-v2/core/schema.js';
import {CONTENT_TYPES} from '../../public/editor-v2/core/authored-content.js';
import {isStructuredType} from '../../public/editor-v2/core/element-content.js';
import {normalizeCardContent} from '../../public/editor-v2/core/card-content.js';
import {resolveNodeStyle} from '../../public/editor-v2/core/canvas-engine.js';

// One local compile-time admission fence. Never enable before every Save,
// Publish, component/template/media/form, Canvas/SSR/public consumer passes
// the same exact bound contract. No environment or user input can bypass it.
export const AUTHORED_BREAKPOINTS_READY=true;
// Independent immutable-snapshot read corridor: after first real publication,
// a write freeze must not remove already verified public pages/media/forms.
export const AUTHORED_BREAKPOINTS_READ_READY=true;
export const authoredBreakpointReadReady=()=>AUTHORED_BREAKPOINTS_READY||AUTHORED_BREAKPOINTS_READ_READY;
const record=(v:unknown):v is Record<string,any>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const hasReserved=(value:unknown)=>record(value)&&Object.keys(value).some(key=>key.startsWith('bp_'));
const invalid=()=>{throw new Error('INVALID_AUTHORED_BREAKPOINTS')};
const unavailable=()=>{throw new Error('AUTHORED_BREAKPOINTS_UNAVAILABLE')};

/** An absent authored registry is distinct from a malformed present value or
 * a reserved reference without a registry. Legacy styles are untouched. */
export function hasAuthoredBreakpointData(document:unknown,pageId:string):boolean{
 if(!record(document)||document.type!=='sanci-page-document'||!record(document.pages)||!Object.hasOwn(document.pages,pageId))return false;
 const page=document.pages[pageId];if(!record(page))return false;
 if(record(page.settings)&&Object.hasOwn(page.settings,'authoredBreakpoints'))return true;
 if(hasReserved(page.metadata?.motionChains))return true;
 if(!record(page.nodes))return false;if(hasExcessPageNodes(page.nodes))return true;
 return Object.values(page.nodes).some(node=>record(node)&&(node.component?.version===3||hasReserved(node.responsive)||hasReserved(node.visibility)||hasReserved(node.metadata?.motionKeyframes)||
  record(node.states)&&Object.values(node.states).some(hasReserved)||Array.isArray(node.metadata?.inspectorStyleContract?.fields)&&node.metadata.inspectorStyleContract.fields.some((field:unknown)=>typeof field==='string'&&field.startsWith('bp_'))));
}

/** Pure local contract verification. This does not grant API permission; the
 * caller supplies the authorized row's exact site/page, never a request
 * payload scope. Runtime admission remains separately OFF until completion. */
export function verifiedAuthoredBreakpointContext(document:unknown,pageId:string,siteId:string):CompiledAuthoredBreakpoints|undefined{
 if(!hasAuthoredBreakpointData(document,pageId))return undefined;
 if(!record(document)||!record(document.pages)||!record(document.pages[pageId]))return invalid();
 const page=document.pages[pageId];if(!record(page.settings)||!Object.hasOwn(page.settings,'authoredBreakpoints'))return invalid();
 const scope=inspectAuthoredBreakpointPage(document,{siteId,pageId,expectedDocumentRevision:document.revision,expectedPageRevision:page.revision});
 return compileAuthoredBreakpointRegistry(scope.registry);
}
export function admittedAuthoredBreakpointContext(document:unknown,pageId:string,siteId:string):CompiledAuthoredBreakpoints|undefined{
 if(!hasAuthoredBreakpointData(document,pageId))return undefined;
 if(!AUTHORED_BREAKPOINTS_READY)return unavailable();
 return verifiedAuthoredBreakpointContext(document,pageId,siteId);
}

/** Read-only caller must additionally prove same active immutable DB snapshot. */
export function readableAuthoredBreakpointContext(document:unknown,pageId:string,siteId:string):CompiledAuthoredBreakpoints|undefined{
 if(!hasAuthoredBreakpointData(document,pageId))return undefined;
 if(!authoredBreakpointReadReady())return unavailable();
 return verifiedAuthoredBreakpointContext(document,pageId,siteId);
}

/** A valid published model can render only its exact rooted reachable nodes
 * and actual element types. Never grant a private child asset/form from a
 * hidden ancestor or a child under a renderer-owned leaf/fallback. */
export function authoredVisibleScopes(page:Record<string,any>,registry:CompiledAuthoredBreakpoints):Map<string,Set<string>>{
 const nodes=page.nodes;if(!record(nodes)||typeof page.rootId!=='string'||!Object.hasOwn(nodes,page.rootId)||hasExcessPageNodes(nodes))return invalid();
 const visible=new Map<string,Set<string>>();
 for(const scope of registry.ids){
  const visited=new Set<string>(),pending=[{id:page.rootId,parentId:null as string|null}];let edges=0;
  while(pending.length){
   const {id,parentId}=pending.pop()!;if(visited.has(id)||!Object.hasOwn(nodes,id))return invalid();visited.add(id);
   const node=nodes[id];if(!record(node)||node.id!==id||node.parentId!==parentId||!Array.isArray(node.children))return invalid();
   if(!isVisibleOnDevice(node,scope,registry))continue;
   const style=resolveNodeStyle(node,scope,registry);if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.contentVisibility==='hidden'||style.opacity!==undefined&&style.opacity!==''&&Number(style.opacity)===0)continue;
   if(node.type!=='root'&&!hasPublicNodeCapability(node))return invalid();
   if(!visible.has(id))visible.set(id,new Set());visible.get(id)!.add(scope);
   const dropsChildren=isLeafType(node.type||'')||node.type==='schedule'||node.metadata?.contentVersion===1&&CONTENT_TYPES.includes(node.type||'')&&node.type!=='spacer'||isStructuredType(node.type||'')&&Boolean(node.props?.contentModel);
   if(node.type==='card'&&node.metadata?.cardContentVersion===1){try{normalizeCardContent(node.props?.cardContent)}catch{continue;}}
   if(!dropsChildren){edges+=node.children.length;if(edges>MAX_PAGE_CHILD_REFERENCE_COUNT)return invalid();for(const child of node.children){if(typeof child!=='string')return invalid();pending.push({id:child,parentId:id});}}
  }
 }
 return visible;
}
const mediaId=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const exactField=(path:string,field:string,registry:CompiledAuthoredBreakpoints)=>path==='style.'+field||registry.ids.some(scope=>path==='responsive.'+scope+'.'+field);

/** CSS background/font assets are only reachable when that field is the
 * effective renderer value at some actually visible authored scope. The
 * original typed asset owner/MIME/right/revision gates remain mandatory. */
export function authoredStyleAssetVisible(node:Record<string,any>,visible:ReadonlySet<string>,path:string,assetId:string,kind:'image'|'font/woff2',registry:CompiledAuthoredBreakpoints):boolean{
 if(!mediaId.test(assetId)||!visible.size||node.type==='root'&&node.metadata?.rootStyleVersion!==1&&node.metadata?.editorRootVersion!==1)return false;
 const field=kind==='image'?'backgroundAssetId':'fontFamily';if(!exactField(path,field,registry))return false;
 for(const scope of visible){
  if(!registry.ids.includes(scope))return false;
  let value:unknown;try{value=resolveNodeStyle(node,scope,registry)[field]}catch{return false;}
  if(typeof value==='string'&&(kind==='image'?value.toLowerCase()===assetId.toLowerCase():value.toLowerCase()==='media:'+assetId.toLowerCase()))return true;
 }
 return false;
}

/** Publication preflight is conservative (own visible field at any authored
 * scope needs its same-site published form); actual public binding requires
 * the form be renderer-reachable and effectively visible somewhere. */
export function authoredPublicationFormIds(page:Record<string,any>,registry:CompiledAuthoredBreakpoints):{ids:string[],error:string|null}{
 const ids=new Set<string>();if(!record(page.nodes))return {ids:[],error:'INVALID_EDITOR_DOCUMENT'};
 for(const node of Object.values(page.nodes)){
  if(!record(node)||node.type!=='form')continue;
  if(!registry.isValidVisibilityMap(node.visibility))return {ids:[],error:'INVALID_AUTHORED_BREAKPOINTS'};
  if(!registry.ids.some(scope=>isVisibleOnDevice(node,scope,registry)))continue;
  const id=node.props?.formId;if(typeof id!=='string'||!mediaId.test(id)||node.props?.formBindingVersion!==1)return {ids:[],error:'FORM_BINDING_REQUIRED'};ids.add(id);
 }
 return {ids:[...ids],error:null};
}
export function authoredPublicFormBinding(page:Record<string,any>,formId:string,registry:CompiledAuthoredBreakpoints):boolean{
 if(!mediaId.test(formId))return false;
 const visible=authoredVisibleScopes(page,registry);
 return [...visible.keys()].some(id=>{const node=page.nodes[id];return node?.type==='form'&&node.props?.formId===formId&&node.props?.formBindingVersion===1});
}
