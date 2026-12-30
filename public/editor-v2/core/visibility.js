import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
/* Canonical per-device visibility for Editor Canvas and public Page Model. */
export const VISIBILITY_DEVICES=Object.freeze(['desktop','tablet','mobile']);
const hasAuthoredVisibility=value=>Boolean(value&&typeof value==='object'&&Object.keys(value).some(key=>key.startsWith('bp_')));

/** Read persisted child IDs without coercing corrupted JSON objects or mutating the Page Model. */
export function safeNodeChildIds(node){
  return Array.isArray(node?.children)
    ? node.children.filter(id=>typeof id==='string'&&id.length>0)
    : [];
}

export function isVisibleOnDevice(node,device='desktop',registry){
  if(!node)return false;
  if(registry!==undefined)return isCompiledAuthoredBreakpointRegistry(registry)&&registry.ids.includes(device)&&registry.isValidVisibilityMap(node.visibility)&&registry.resolveVisibility(node.visibility,device).visible;
  if(hasAuthoredVisibility(node.visibility)||typeof device==='string'&&device.startsWith('bp_'))return false;
  // Old persisted Page Models may use a single false value.
  return node?.visibility!==false&&node?.visibility?.[device]!==false;
}

export function normalizeVisibility(value,registry){
  if(registry!==undefined){
    if(!isCompiledAuthoredBreakpointRegistry(registry)||!registry.isValidVisibilityMap(value))throw Error('Érvénytelen szerkesztett láthatóság/töréspont.');
    const result=Object.fromEntries(VISIBILITY_DEVICES.map(id=>[id,registry.resolveVisibility(value,id).visible]));
    // Missing custom flags remain absent so their legacy-range default can
    // follow a later explicit legacy visibility edit instead of freezing it.
    if(value!==false)for(const id of registry.ids)if(!VISIBILITY_DEVICES.includes(id)&&Object.hasOwn(value,id))result[id]=value[id];
    return result;
  }
  if(hasAuthoredVisibility(value))throw Error('Szerkesztett láthatósághoz töréspont-regiszter szükséges.');
  if(value===false)return {desktop:false,tablet:false,mobile:false};
  return Object.fromEntries(VISIBILITY_DEVICES.map(device=>[device,value?.[device]!==false]));
}

export function getNodeVisibilityState(page,nodeId,device='desktop',registry){
  const node=registry!==undefined&&!Object.hasOwn(page?.nodes||{},nodeId)?null:page?.nodes?.[nodeId];
  if(!node)return {ownVisible:false,effectiveVisible:false,hiddenByAncestorId:null};
  const ownVisible=isVisibleOnDevice(node,device,registry);
  let parentId=node.parentId,hiddenByAncestorId=null,hierarchyValid=true;
  const seen=new Set([nodeId]);
  while(parentId&&parentId!==page.rootId&&!seen.has(parentId)){
    seen.add(parentId);
    const parent=registry!==undefined&&!Object.hasOwn(page.nodes,parentId)?null:page.nodes[parentId];
    if(!parent){if(registry!==undefined)hierarchyValid=false;break;}
    if(!isVisibleOnDevice(parent,device,registry)){hiddenByAncestorId=parentId;break}
    parentId=parent.parentId;
  }
  if(registry!==undefined&&nodeId!==page.rootId&&!hiddenByAncestorId&&parentId!==page.rootId)hierarchyValid=false;
  return {ownVisible,effectiveVisible:ownVisible&&!hiddenByAncestorId&&hierarchyValid,hiddenByAncestorId};
}

/**
 * Traverses only nodes that can actually render on this device. Root itself
 * is a Page Model container and is not a renderable element.
 * Hidden ancestors exclude their entire subtree, including data-driven nodes.
 */
export function collectVisibleDescendants(page,device='desktop',registry){
  const nodes=page?.nodes??{};
  const visible=[],seen=new Set([page?.rootId]);
  const visit=(id,parentId)=>{
    if(seen.has(id))return;
    seen.add(id);
    const node=registry!==undefined&&!Object.hasOwn(nodes,id)?null:nodes[id];
    if(registry!==undefined&&node?.parentId!==parentId||!isVisibleOnDevice(node,device,registry))return;
    visible.push(node);
    for(const child of safeNodeChildIds(node))visit(child,id);
  };
  const root=registry!==undefined&&!Object.hasOwn(nodes,page?.rootId)?null:nodes[page?.rootId];
  for(const id of safeNodeChildIds(root))visit(id,page.rootId);
  return visible;
}
