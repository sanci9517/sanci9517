import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
/* Native, opt-in whole-surface links, with one real accessible anchor.
 * Extends the existing SANCI channel-card anchor pseudo-element pattern
 * (sanci-native-polish.css), not delegated clicks or nested anchors. The Page Model verifies the static
 * subtree before attributes are emitted; Canvas never emits these attributes.
 */
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {resolveNodeStyle,needsRelativeOffsetPosition,safeCssText} from './canvas-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {hasStateStyles} from './state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {isVisibleOnDevice,VISIBILITY_DEVICES} from './visibility.js?v=20261205-runtime-parity-v1&authored-breakpoints=v1';

const surfaces=new Set(['section','grid']);
const passiveContainers=new Set(['section','grid','container','row','columns','flex','stack','group','slot']);
const passiveLeaves=new Set(['heading','text','image','quote','badge','icon','divider','spacer']);
// A small, bounded tree is enough for an authored card. Unknown, recursive or
// mixed-interaction subtrees fail closed to the ordinary, visible CTA.
export const MAX_STRETCHED_LINK_NODES=80;
const ownNode=(nodes,id)=>typeof id==='string'&&id&&nodes&&Object.hasOwn(nodes,id)&&nodes[id]?.id===id?nodes[id]:null;
const native=node=>node?.metadata?.contentVersion===1;
const noBindings=node=>!node?.dataBindings||Object.keys(node.dataBindings).length===0;
const noActions=node=>node?.interactions==null||Array.isArray(node.interactions)&&node.interactions.length===0;
const passiveFocus=(node,device,registry)=>Boolean(node?.states&&Object.keys(node.states).length&&hasStateStyles(node,'focus-visible',device,registry));
const childIds=node=>Array.isArray(node?.children)&&node.children.every(id=>typeof id==='string'&&id.length>0)?node.children:null;
const neutral=(value,defaultValue='none')=>value==null||value===''||safeCssText(value)===defaultValue;
const sourceStackKeys=new Set(['rotate','scale','translate','filter','backdropFilter','isolation','mixBlendMode','opacity','transform']);
const hasConflictingState=(node,device,registry)=>{
  const states=node.states;
  if(!states||typeof states!=='object')return false;
  // State CSS can itself create a containing block or stacking context. A
  // color/border/underline state remains editable and works on the true link.
  const deviceIndex=VISIBILITY_DEVICES.indexOf(device);
  return Object.values(states).some(state=>state&&typeof state==='object'&&(
    Object.keys(state).some(key=>sourceStackKeys.has(key))||
    (registry?registry.cascadeForScope(device):VISIBILITY_DEVICES.slice(0,deviceIndex+1)).some(scope=>state[scope]&&typeof state[scope]==='object'&&Object.keys(state[scope]).some(key=>sourceStackKeys.has(key)))
  ));
};
function compatibleSourceLink(node,device,registry){
  if(!native(node)||node.type!=='link'||node.props?.linkStretched!==true||node.accessibility?.decorative===true||!noBindings(node)||!noActions(node)||childIds(node)?.length!==0||!isVisibleOnDevice(node,device,registry))return false;
  if(typeof node.props.text!=='string'||!node.props.text.trim()||typeof node.props.href!=='string')return false;
  try{validatedLinkHref(node.props.href)}catch{return false}
  const style=resolveNodeStyle(node,device,registry);
  // A positioned/transformed/filtered source would make its own pseudo-
  // element's containing block the CTA, not the intended parent surface.
  if(!neutral(style.position,'static')||needsRelativeOffsetPosition(style)||['none','contents'].includes(style.display))return false;
  if(!neutral(style.rotate)||!neutral(style.scale)||!neutral(style.translate)||!neutral(style.filter)||!neutral(style.backdropFilter)||!neutral(style.transform)||!neutral(style.animationName)||!neutral(style.isolation,'auto')||!neutral(style.mixBlendMode,'normal')||!neutral(style.opacity,'1')||!neutral(style.zIndex,'auto')||node.metadata?.motionKeyframes||hasConflictingState(node,device,registry))return false;
  return true;
}
function compatibleSurface(node,device,registry){
  if(!native(node)||!surfaces.has(node.type)||node.accessibility?.decorative===true||node.props?.filterEnabled===true||!noBindings(node)||!noActions(node)||passiveFocus(node,device,registry)||!isVisibleOnDevice(node,device,registry))return false;
  const style=resolveNodeStyle(node,device,registry);
  // An authored relative container is preferred. For the default static
  // layout the renderer adds relative positioning without overriding an
  // explicit author choice; incompatible layout/position keeps a regular CTA.
  return neutral(style.position,'relative')&&neutral(style.isolation,'isolate')&&
    (style.display==null||style.display===''||['block','flex','grid','inline-block','inline-flex','inline-grid'].includes(style.display));
}
function passive(node,device,registry){
  if(!native(node)||!noActions(node)||!noBindings(node)||passiveFocus(node,device,registry))return false;
  if(passiveContainers.has(node.type)){
    if(node.props?.filterEnabled===true)return false;
  }else if(!passiveLeaves.has(node.type)||childIds(node)?.length!==0)return false;
  const style=resolveNodeStyle(node,device,registry);
  // Preserve the actual anchor as the pointer target. Do not mask an authored
  // upper layer: the ordinary CTA remains functional instead.
  const zIndex=safeCssText(style.zIndex);
  return (neutral(style.position,'static')||style.position==='relative')&&(neutral(style.zIndex,'auto')||(/^-?\d+$/.test(zIndex)&&Number(zIndex)<=1));
}

/** Return the unique eligible, direct CTA on a bounded passive surface, or null.
 * Hidden interactive descendants are also rejected; a later visibility change
 * or responsive render cannot silently create an overlapping hit target.
 */
export function stretchedLinkForSurface(surface,nodes,{device='desktop',registry}={}){
  if((registry!==undefined?(!isCompiledAuthoredBreakpointRegistry(registry)||!registry.ids.includes(device)):!VISIBILITY_DEVICES.includes(device))||!surface||ownNode(nodes,surface.id)!==surface||!compatibleSurface(surface,device,registry))return null;
  const direct=childIds(surface);
  if(!direct?.length||direct.length>=MAX_STRETCHED_LINK_NODES)return null;
  const directLinks=direct.map(id=>ownNode(nodes,id)).filter(node=>node?.type==='link'&&node.props?.linkStretched===true);
  if(directLinks.length!==1)return null;
  const link=directLinks[0];
  if(link.parentId!==surface.id||!compatibleSourceLink(link,device,registry))return null;
  const seen=new Set([surface.id]);
  const pending=direct.map(id=>[id,surface.id]);
  while(pending.length){
    const [id,parentId]=pending.pop();
    if(seen.has(id)||seen.size>=MAX_STRETCHED_LINK_NODES)return null;
    const node=ownNode(nodes,id);
    if(!node||node.parentId!==parentId)return null;
    seen.add(id);
    if(id===link.id)continue;
    if(!passive(node,device,registry))return null;
    const children=childIds(node);
    if(!children||children.length>MAX_STRETCHED_LINK_NODES-seen.size-pending.length)return null;
    for(const childId of children)pending.push([childId,id]);
  }
  return link;
}

/** Public renderer only. Values are constant strings, never author selectors,
 * CSS, URLs or HTML. The link's href/target/ARIA remain the normal native
 * authored link contract. No duplicate focus target and no synthetic click.
 */
export function stretchedLinkAttributes(node,nodes,{device='desktop',registry}={}){
  if(node?.type==='link'&&node.props?.linkStretched===true){
    const parent=ownNode(nodes,node.parentId);
    return stretchedLinkForSurface(parent,nodes,{device,registry})?.id===node.id?{'data-stretched-link':'1'}:{};
  }
  if(surfaces.has(node?.type)&&stretchedLinkForSurface(node,nodes,{device,registry}))return {'data-stretched-link-surface':'1'};
  return {};
}
