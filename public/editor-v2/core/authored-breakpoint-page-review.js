/* P2 pure preflight prototype, not wired to Save/Publish, commands or renderer.
 * Page settings contain the proposed exact authored registry; every stored
 * reference is classified before allowing a future explicit migration. */
import {compileAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
import {validateInspectorStyleContract} from './inspector-style-contract.js?authored-breakpoints=v1';
import {isSafeResponsivePropertyKey} from './responsive.js';
import {isLinkedComponentInstance} from './component-instances.js?authored-breakpoints=v2';
import {STATE_IDS,validateStateStyles} from './state-styles.js?authored-breakpoints=v1';
import {validateMotionTimeline,validatePageMotionKeyframes,MOTION_CHAIN_LIMITS} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {MAX_PAGE_NODE_COUNT,MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_CHILD_REFERENCE_COUNT} from './hierarchy-limits.js';

export const MAX_BREAKPOINT_REVIEW_REFERENCES=8000;
const idPattern=/^[A-Za-z0-9_-]{1,160}$/u;
const own=(record,key)=>Object.hasOwn(record,key);
const plain=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null));
const data=(value,key)=>{if(!plain(value))return undefined;const descriptor=Object.getOwnPropertyDescriptor(value,key);return descriptor?.enumerable===true&&own(descriptor,'value')?descriptor.value:undefined;};
const hasData=(value,key)=>plain(value)&&own(value,key)&&Object.getOwnPropertyDescriptor(value,key)?.enumerable===true&&own(Object.getOwnPropertyDescriptor(value,key),'value');
const safeRecord=value=>plain(value)&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&hasData(value,key));
const validId=value=>typeof value==='string'&&idPattern.test(value);
const validRevision=value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647;
const validScalar=value=>typeof value==='string'&&value.trim()!==''||typeof value==='number'&&Number.isFinite(value);
const denseArray=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,i)=>Object.getOwnPropertyDescriptor(value,String(i))).every(d=>d?.enumerable===true&&own(d,'value'));
const knownStates=new Set([...STATE_IDS,'focus']);
const fail=()=>{throw new RangeError('A mentett szerkesztett töréspont-hivatkozások nem ellenőrizhetők teljes körűen.');};

function scopeEnvelope(value,registry){
  if(!safeRecord(value)||data(value,'version')!==1)return fail();
  const keys=Object.keys(value).filter(key=>key!=='version');if(!keys.length||keys.some(key=>!registry.ids.includes(key)))return fail();return keys;
}

/** Read only the exact active page, tenant and both revision counters. The
 * census is a structural/typed reference inventory, not a proof of computed
 * rendering, supported node-specific state/motion behavior or full Save
 * admission. No author values or arbitrary content escape the review. */
export function inspectAuthoredBreakpointPage(document,{pageId,siteId,expectedDocumentRevision,expectedPageRevision}={}){
  if(!safeRecord(document)||document.type!=='sanci-page-document'||document.schemaVersion!==1||!validId(pageId)||!validId(siteId)||document.siteId!==siteId||document.activePageId!==pageId||!validRevision(expectedDocumentRevision)||document.revision!==expectedDocumentRevision||!validRevision(expectedPageRevision)||!safeRecord(document.pages)||Object.keys(document.pages).length!==1||!own(document.pages,pageId))return fail();
  const page=document.pages[pageId];if(!safeRecord(page)||page.id!==pageId||page.revision!==expectedPageRevision||!validId(page.rootId)||!safeRecord(page.nodes)||!own(page.nodes,page.rootId)||!safeRecord(page.settings)||!safeRecord(page.metadata))return fail();
  // Only an absent property means legacy. Explicit undefined on in-memory
  // objects is malformed, never a covert way to discard a saved registry.
  const hasRegistry=own(page.settings,'authoredBreakpoints');if(hasRegistry&&page.settings.authoredBreakpoints===undefined)return fail();
  const registry=compileAuthoredBreakpointRegistry(hasRegistry?page.settings.authoredBreakpoints:undefined);
  const nodes=page.nodes,ids=Object.keys(nodes);if(!ids.length||ids.length>MAX_PAGE_NODE_COUNT)return fail();
  const references=[],seen=new Set(),pending=[{id:page.rootId,parentId:null,depth:0}];let edges=0;
  function add(scopeId,kind,nodeId,path){if(references.length>=MAX_BREAKPOINT_REVIEW_REFERENCES)return fail();references.push({scopeId,kind,nodeId,path});}
  while(pending.length){
    const {id,parentId,depth}=pending.pop();
    if(!validId(id)||seen.has(id)||depth>MAX_PAGE_HIERARCHY_DEPTH||!own(nodes,id))return fail();
    const node=nodes[id];if(!safeRecord(node)||node.id!==id||node.parentId!==parentId||typeof node.type!=='string'||(parentId===null?node.type!=='root':node.type==='root')||!Array.isArray(node.children)||node.children.length>MAX_PAGE_CHILD_REFERENCE_COUNT||!denseArray(node.children)||!safeRecord(node.metadata))return fail();
    seen.add(id);edges+=node.children.length;if(edges>MAX_PAGE_CHILD_REFERENCE_COUNT)return fail();
    if(node.component!==undefined&&node.component!==null&&(!isLinkedComponentInstance(node)||node.component.siteId!==siteId))return fail();
    if(node.component&&node.component.version===3&&(!hasRegistry||!compareAuthoredBreakpointRegistries(node.component.registry,registry.registry).compatibleForTransfer))return fail();
    if(node.component&&node.component.version!==3&&hasRegistry&&!compareAuthoredBreakpointRegistries(undefined,registry.registry).compatibleForTransfer)return fail();
    if(!registry.isValidResponsiveMap(node.responsive)||!registry.isValidVisibilityMap(node.visibility)||!safeRecord(node.states))return fail();
    for(const [scope,styles] of Object.entries(node.responsive))for(const field of Object.keys(styles))add(scope,'responsive',id,'responsive.'+scope+'.'+field);
    if(node.visibility!==false)for(const scope of Object.keys(node.visibility))add(scope,'visibility',id,'visibility.'+scope);
    for(const [state,styles] of Object.entries(node.states)){
      if(!knownStates.has(state)||!safeRecord(styles))return fail();
      for(const [key,value] of Object.entries(styles)){
        if(registry.ids.includes(key)){
          if(!registry.isValidResponsiveMap({[key]:value}))return fail();
          for(const field of Object.keys(value))add(key,'state',id,'states.'+state+'.'+key+'.'+field);
        }else if(!isSafeResponsivePropertyKey(key)||!validScalar(value))return fail();
        // Direct legacy hover/focus fields are intentionally not a scoped use.
      }
    }
    validateStateStyles(node,registry);
    if(!validateInspectorStyleContract(node,registry))return fail();
    if(own(node.metadata,'inspectorStyleContract')){
      const contract=node.metadata.inspectorStyleContract;
      if(!safeRecord(contract)||Object.keys(contract).length!==2||contract.version!==1||!Array.isArray(contract.fields)||contract.fields.length>MAX_BREAKPOINT_REVIEW_REFERENCES||!denseArray(contract.fields)||new Set(contract.fields).size!==contract.fields.length)return fail();
      for(const field of contract.fields){
        if(typeof field!=='string')return fail();const split=field.indexOf(':'),scope=field.slice(0,split),key=field.slice(split+1);
        if(split<1||!isSafeResponsivePropertyKey(key)||scope!=='style'&&!registry.ids.includes(scope))return fail();
        const values=scope==='style'?node.style:node.responsive[scope];if(!safeRecord(values)||!own(values,key)||!validScalar(values[key]))return fail();
        if(scope!=='style')add(scope,'inspector-contract',id,'metadata.inspectorStyleContract.fields.'+field);
      }
    }
    if(own(node.metadata,'motionKeyframes')){
      if(node.type==='root')return fail();const motion=node.metadata.motionKeyframes;
      for(const scope of scopeEnvelope(motion,registry)){
        if(motion[scope]!==null)validateMotionTimeline(motion[scope]);
        // Explicit null suppresses inherited motion and must never disappear.
        add(scope,'motion',id,'metadata.motionKeyframes.'+scope);
      }
    }
    for(let i=node.children.length-1;i>=0;i--){const child=node.children[i];if(!validId(child))return fail();pending.push({id:child,parentId:id,depth:depth+1});}
  }
  if(seen.size!==ids.length)return fail();
  if(own(page.metadata,'motionChains')){
    const chains=page.metadata.motionChains;if(page.metadata.sanciSiteShell===true)return fail();
    for(const scope of scopeEnvelope(chains,registry)){
      const chain=chains[scope];if(!Array.isArray(chain)||chain.length<2||chain.length>MOTION_CHAIN_LIMITS.maxNodes||!denseArray(chain)||new Set(chain).size!==chain.length||chain.some(id=>!validId(id)||!seen.has(id)||id===page.rootId))return fail();
      // Inventory each exact node member without copying its animation;
      // canonical chain timing/trigger validation follows after the walk.
      for(const id of chain)add(scope,'chain',id,'page.metadata.motionChains.'+scope);
    }
  }
  // Canonical timeline/target/trigger/causal-chain validation now accepts
  // the exact compiled registry; no duplicate semantics in the review.
  validatePageMotionKeyframes(page,registry);
  references.sort((a,b)=>a.scopeId.localeCompare(b.scopeId)||a.nodeId.localeCompare(b.nodeId)||a.path.localeCompare(b.path));
  return {siteId,pageId,documentRevision:expectedDocumentRevision,pageRevision:expectedPageRevision,registry:registry.registry,references};
}

/** Dependency review only. Any removal of stored values requires explicit
 * migration/discard review; bound/order/addition changes require a separate
 * computed geometry preview even if no exact direct reference is removed.
 * Returning zero is not approval to apply or publish. */
export function planAuthoredBreakpointChange(document,{pageId,siteId,expectedDocumentRevision,expectedPageRevision,nextRegistry}={}){
  if(nextRegistry===undefined)return fail();
  const current=inspectAuthoredBreakpointPage(document,{pageId,siteId,expectedDocumentRevision,expectedPageRevision}),next=compileAuthoredBreakpointRegistry(nextRegistry);
  const changes=compareAuthoredBreakpointRegistries(current.registry,next.registry),removed=new Set(changes.removed);
  const affectedReferences=current.references.filter(item=>removed.has(item.scopeId));
  return {...current,nextRegistry:next.registry,changes,affectedReferences,requiresExplicitReferenceMigration:affectedReferences.length>0,requiresGeometryPreview:!changes.compatibleForTransfer};
}
