import {getProperty} from './property-registry.js?v=20261205-motion-components-v1';
import {normalizeInspectorValue} from './property-values.js?v=20261205-motion-components-v1';
import {resolveResponsiveValue,normalizeResponsive} from './responsive.js?v=20261203-editor-components-responsive-v2';

// State styles reuse the Inspector's typed value contracts. Only these visual
// properties are admitted: no layout/visibility/asset/HTML/URL changes. Keep
// CSS shorthands ahead of their longhands for deterministic corner/decoration
// overrides. Existing ten ids retain their order and persisted meaning.
export const STATE_PROPERTY_IDS=Object.freeze([
  'typography.color','background.color','background.gradient','border.color','shadow.box','opacity.value',
  'typography.textDecoration','typography.fontWeight','transform.rotate','transform.scale',
  'typography.fontStyle','typography.textShadow','typography.decorationThickness','typography.underlineOffset',
  'radius.all','radius.topLeft','radius.topRight','radius.bottomRight','radius.bottomLeft',
  'filter.effect','filter.backdrop','filter.mixBlend','background.blend','filter.isolation',
  'transform.origin','transform.translate'
]);
export const GRADIENTS=Object.freeze(['none','linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)','linear-gradient(135deg, #111827 0%, #475569 100%)','linear-gradient(135deg, #fb7185 0%, #fbbf24 100%)','linear-gradient(180deg, #ffffff 0%, #e0e7ff 100%)']);
const STATES=['hover','focus-visible'], DEVICES=['desktop','tablet','mobile'];
const MOTION_KEYS=new Set(['rotate','scale','transformOrigin','translate']);

/** The editor and mutation/rendering paths share the registry's node filter. */
export function listStateProperties(node){
  return STATE_PROPERTY_IDS.map(getProperty).filter(property=>property&&(!node?.type||!Array.isArray(property.appliesTo)||property.appliesTo.includes(node.type)));
}

export function normalizeStatePatch(node,state,device,patch){
  if(!STATES.includes(state)||!DEVICES.includes(device))throw new Error('Érvénytelen állapot vagy nézet.');
  const responsive={...node.states?.[state],...normalizeResponsive(node.states?.[state])};
  const properties=listStateProperties(node);
  for(const [key,value] of Object.entries(patch||{})){
    const property=properties.find(item=>item.key===key);if(!property)throw new Error('Ez a mező nem használható interaktív állapotban ezen az elemen.');
    if(value===undefined)delete responsive[device][key];else responsive[device][key]=normalizeInspectorValue(property,value);
  }
  return {...node.states,[state]:responsive};
}
export function validateStateStyles(node){
  if(node.metadata?.stateVersion!==1)return;
  for(const state of STATES)for(const device of DEVICES)normalizeStatePatch(node,state,device,node.states?.[state]?.[device]||{});
}

// Resolve the closest valid override, not a malformed legacy value that masks
// a usable desktop/tablet state. Versioned Save/Publish still reject invalid
// data; public rendering is defensive and cannot emit arbitrary declarations.
function resolveStateValue(responsive,property,device){
  const index=DEVICES.indexOf(device);
  for(let i=index;i>=0;i--){
    const scope=DEVICES[i],resolved=resolveResponsiveValue(responsive,property.key,scope);
    if(resolved.source!==scope)continue;
    try{return normalizeInspectorValue(property,resolved.value)}catch{}
  }
  return '';
}
function stateDeclarations(node,state,device){
  let visual='',motion='';
  const responsive=node.states?.[state];
  for(const property of listStateProperties(node)){
    const normalized=resolveStateValue(responsive,property,device);if(normalized==='')continue;
    const key=property.key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
    const declaration=`${key}:${normalized}!important;`;
    if(MOTION_KEYS.has(property.key))motion+=declaration;
    else visual+=declaration;
  }
  return {visual,motion};
}
export function hasStateStyles(node,state,device='desktop'){
  if(!STATES.includes(state)||!DEVICES.includes(device))return false;
  if(state==='focus-visible'&&typeof node?.states?.focus?.outlineColor==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(node.states.focus.outlineColor))return true;
  if(node?.metadata?.stateVersion!==1)return false;
  const {visual,motion}=stateDeclarations(node,state,device);return Boolean(visual||motion);
}
export function buildStateStyles(page,device='desktop'){
  let css='';
  if(!DEVICES.includes(device))return css;
  for(const node of Object.values(page?.nodes||{})){
    if(node?.metadata?.stateVersion!==1||typeof node.id!=='string'||!/^[-\w]+$/.test(node.id))continue;
    for(const state of STATES){
      const {visual,motion}=stateDeclarations(node,state,device);
      if(!visual&&!motion)continue;
      const selector=`.creator-state-enabled[data-node-id="${node.id}"]`;
      const preview=`${selector}[data-editor-state="${state}"]`;
      const actual=`${selector}:not([data-editor-state]):${state}`;
      // Actual mouse hover is capability-gated so tapping a touch screen cannot
      // stick a native hover style. Explicit Editor preview works on touch too.
      // State transforms (including transform-origin) are opt-in only when
      // reduced motion is not requested; colors, borders and focus cues remain.
      if(state==='hover'){
        if(visual)css+=`${preview}{${visual}}@media (hover: hover){${actual}{${visual}}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}}@media (hover: hover) and (prefers-reduced-motion: no-preference){${actual}{${motion}}}`;
      }else{
        if(visual)css+=`${actual},${preview}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${actual},${preview}{${motion}}}`;
      }
    }
  }
  return css;
}
export function applyStateStyles(root,page,device){
  let sheet=root.querySelector(':scope > style[data-creator-states]');if(!sheet){sheet=document.createElement('style');sheet.dataset.creatorStates='1';root.append(sheet)}sheet.textContent=buildStateStyles(page,device);
}
