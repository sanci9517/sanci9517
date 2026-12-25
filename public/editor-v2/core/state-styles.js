import {liveDefaults,liveIssue} from './authored-live-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1';
import {getProperty} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1';
import {normalizeInspectorValue} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1';
import {resolveResponsiveValue,normalizeResponsive} from './responsive.js?v=20261203-editor-components-responsive-v2';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1';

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
// Cascade order: expansion, pointer, keyboard focus, then the real Form
// lifecycle. Its explicit status wins conflicting decorative properties while
// the native keyboard focus outline remains available. Only one Form state
// may exist per mount at a time.
const FORM_STATES=Object.freeze(['loading','submitting','success','error']);
const LIVE_COMMON_STATES=Object.freeze(['unknown','loading','stale','unavailable']);
const LIVE_STREAM_STATES=Object.freeze(['live','not_listed']);
const LIVE_AGGREGATE_STATES=Object.freeze(['fresh']);
const LIVE_EXTRA_STATES=Object.freeze(['unknown','live','not_listed','fresh','stale','unavailable']);
function liveStatesFor(node){
  if(node?.metadata?.contentVersion!==1)return [];
  if(['live','streamcount'].includes(node.type))return [...LIVE_COMMON_STATES,...LIVE_STREAM_STATES];
  if(['followers','subs'].includes(node.type))return [...LIVE_COMMON_STATES,...LIVE_AGGREGATE_STATES];
  return [];
}
const nativeLive=node=>liveStatesFor(node).length>0&&node.accessibility?.decorative!==true&&!liveIssue(node.type,{...liveDefaults(node.type),...node.props});
const liveState=(node,state)=>liveStatesFor(node).includes(state);
export const STATE_IDS=Object.freeze(['expanded','hover','active','focus-visible',...FORM_STATES,'selected','disabled',...LIVE_EXTRA_STATES]);
const DEVICES=['desktop','tablet','mobile'];
const LEGACY_STATES=['hover','focus-visible'];
const NEW_STATES=['expanded','active',...FORM_STATES,'selected','disabled',...LIVE_EXTRA_STATES];
const disabledType=node=>node?.type==='button'&&node?.metadata?.contentVersion===1;
const nativeDisabled=node=>disabledType(node)&&node.accessibility?.decorative!==true;
const selectedType=node=>node?.type==='tabs';
const nativeSelected=node=>selectedType(node)&&node.accessibility?.decorative!==true&&(node.metadata?.contentVersion===1||!!node.props?.contentModel);
const activeType=node=>['button','link','submit'].includes(node?.type);
const expandedType=node=>node?.type==='accordion'||(node?.metadata?.contentVersion===1&&['dropdown','modal'].includes(node?.type));
function isNativeAction(node){
  if(!activeType(node)||node.accessibility?.decorative===true)return false;
  if(node.metadata?.contentVersion===1){
    if(node.type==='button')return true;
    if(node.type!=='link')return false;
  }
  const href=node.metadata?.contentVersion===1?node.props?.href:node.props?.url||node.props?.href;
  try{return typeof href==='string'&&Boolean(validatedLinkHref(href));}catch{return false;}
}
function isNativeDisclosure(node){
  return expandedType(node)&&node.accessibility?.decorative!==true&&(node.metadata?.contentVersion===1||!!node.props?.contentModel);
}
const formType=node=>node?.type==='form'&&node.metadata?.contentVersion===1;
const isNativeForm=node=>formType(node)&&node.accessibility?.decorative!==true&&node.props?.formBindingVersion===1&&typeof node.props?.formId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(node.props.formId);
/** Expose only states backed by the element's actual public semantics. */
export function listNodeStates(node){
  // Preserve the established hover/focus UI order independently of cascade.
  return [...LEGACY_STATES,...(isNativeAction(node)?['active']:[]),...(isNativeDisclosure(node)?['expanded']:[]),...(isNativeForm(node)?FORM_STATES:[]),...(nativeSelected(node)?['selected']:[]),...(nativeDisabled(node)?['disabled']:[]),...(nativeLive(node)?liveStatesFor(node):[])];
}
const permittedStateShape=(node,state)=>LEGACY_STATES.includes(state)||(state==='active'&&activeType(node))||(state==='expanded'&&expandedType(node))||(FORM_STATES.includes(state)&&formType(node))||(state==='selected'&&selectedType(node))||(state==='disabled'&&disabledType(node))||liveState(node,state);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const MOTION_KEYS=new Set(['rotate','scale','transformOrigin','translate']);

/** The editor and mutation/rendering paths share the registry's node filter. */
export function listStateProperties(node){
  return STATE_PROPERTY_IDS.map(getProperty).filter(property=>property&&(!node?.type||!Array.isArray(property.appliesTo)||property.appliesTo.includes(node.type)));
}

export function normalizeStatePatch(node,state,device,patch){
  if(!listNodeStates(node).includes(state)||!DEVICES.includes(device))throw new Error('Érvénytelen állapot vagy nézet ezen az elemen.');
  return patchStateStyles(node,state,device,patch);
}
function patchStateStyles(node,state,device,patch){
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
  // Older versioned documents may retain direct legacy hover/focus values.
  // New states accept only typed responsive scopes, never arbitrary selector
  // or legacy CSS fields. A link temporarily missing its destination can keep
  // previously authored active values until repaired, without emitting CSS.
  for(const [state,value] of Object.entries(node.states||{})){
    if(state==='focus')continue;
    if(!permittedStateShape(node,state))throw new Error('Érvénytelen interaktív állapot ezen az elemen.');
    if(NEW_STATES.includes(state)){
      if(!record(value)||Object.keys(value).some(scope=>!DEVICES.includes(scope)))throw new Error('Érvénytelen interaktív állapotérték.');
      for(const scope of Object.keys(value))if(!record(value[scope]))throw new Error('Érvénytelen interaktív állapotérték.');
    }
    for(const device of DEVICES)patchStateStyles(node,state,device,value?.[device]||{});
  }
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
  if(!listNodeStates(node).includes(state)||!DEVICES.includes(device))return false;
  if(state==='focus-visible'&&typeof node?.states?.focus?.outlineColor==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(node.states.focus.outlineColor))return true;
  if(node?.metadata?.stateVersion!==1)return false;
  const {visual,motion}=stateDeclarations(node,state,device);return Boolean(visual||motion);
}
// All native selectors end in the same specificity as hover/focus-visible,
// so source order defines precedence. A disclosure can match only its own
// immediate details group, never another nested Page Model node's details.
// The two Canvas hosts are explicit and cannot match arbitrary descendants.
function selectedTabSelectors(base,node){
  const authored=node.metadata?.contentVersion===1;
  const group=authored?'.creator-tabs':'.visual-structured-tabs';
  const host=authored?'.creator-content-host':'.structured-preview';
  const leaf=' > [role=tablist] > [role=tab][aria-selected="true"]';
  return `${base} > :where(${group})${leaf},${base} > :where(${host}) > :where(${group})${leaf}`;
}
function liveWidgetSelectors(base,node,state=null){
  // Match exactly the immediate bound widget of this Page Model node. The
  // protected Canvas host is the only alternate wrapper; no nested widget or
  // author-controlled selector can opt into a provider-derived visual state.
  const widget=`.creator-live-widget[data-creator-live-type="${node.type}"][data-creator-live-node="${node.id}"]${state?`[data-creator-live-state="${state}"]`:''}`;
  return `${base} > ${widget},${base} > :where(.creator-content-host) > ${widget}`;
}
function actualSelector(selector,node,state){
  const base=`${selector}:not([data-editor-state])`;
  if(liveState(node,state))return liveWidgetSelectors(base,node,state);
  if(state==='selected')return selectedTabSelectors(base,node);
  if(state==='disabled')return `${base}:is(button:disabled,[data-preview-native-disabled="1"])`;
  if(FORM_STATES.includes(state))return `${base}:has(> :where(.creator-public-form)[data-creator-form-state="${state}"])`;
  if(state==='active')return `${base}:where(button:not(:disabled),a[href]):active:where(:not([data-creator-touch-input]))`;
  if(state==='expanded'){
    if(node.type==='modal')return `${base}:has(> :where(.creator-modal) > :where(dialog.creator-modal-dialog)[open])`;
    const group=node.metadata?.contentVersion===1?'.creator-accordion':'.visual-structured-accordion';
    const host=node.metadata?.contentVersion===1?'.creator-content-host':'.structured-preview';
    return `${base}:has(> :where(${group}) > :where(details)[open],> :where(${host}) > :where(${group}) > :where(details)[open])`;
  }
  return `${base}:${state}`;
}
export function buildStateStyles(page,device='desktop'){
  let css='';
  if(!DEVICES.includes(device))return css;
  for(const node of Object.values(page?.nodes||{})){
    if(node?.metadata?.stateVersion!==1||typeof node.id!=='string'||!/^[-\w]+$/.test(node.id))continue;
    for(const state of STATE_IDS){
      if(!listNodeStates(node).includes(state))continue;
      const {visual,motion}=stateDeclarations(node,state,device);
      if(!visual&&!motion)continue;
      const selector=`.creator-state-enabled[data-node-id="${node.id}"]`;
      const previewBase=`${selector}[data-editor-state="${state}"]`;
      const preview=liveState(node,state)?liveWidgetSelectors(previewBase,node):state==='selected'?selectedTabSelectors(previewBase,node):previewBase;
      const actual=actualSelector(selector,node,state);
      // Actual mouse hover is capability-gated so tapping a touch screen cannot
      // stick a native hover style. Explicit Editor preview works on touch too.
      // State transforms (including transform-origin) are opt-in only when
      // reduced motion is not requested; colors, borders and focus cues remain.
      if(state==='hover'){
        if(visual)css+=`${preview}{${visual}}@media (hover: hover){${actual}{${visual}}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}}@media (hover: hover) and (prefers-reduced-motion: no-preference){${actual}{${motion}}}`;
      }else if(liveState(node,state)){
        // A live-data visual preview never changes the actual observation or
        // triggers a provider request. Public styles follow only the runtime's
        // validated observation marker, including its stale/expiry transitions.
        if(visual)css+=`${preview},${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview},${actual}{${motion}}}`;
      }else if(state==='selected'){
        // Style the actual selected tab, not the group or an unrelated nested
        // tab. Selection is owned by the existing keyboard/click runtime.
        if(visual)css+=`${preview},${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview},${actual}{${motion}}}`;
      }else if(state==='disabled'){
        // Disabled styling belongs to a native disabled button; Canvas uses a
        // private visual marker so the editing wrapper remains selectable.
        if(visual)css+=`${preview}{${visual}}${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}${actual}{${motion}}}`;
      }else if(state==='expanded'||FORM_STATES.includes(state)){
        // A browser without :has can still render the explicit preview rule.
        if(visual)css+=`${preview}{${visual}}${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}${actual}{${motion}}}`;
      }else if(state==='active'){
        const pointer=`${selector}:where([data-creator-pointer-active="1"]):where(:not([data-editor-state]))`;
        // Mobile browsers may keep :active matched after a tap. Track the
        // transient pointer press explicitly on touch, then suppress that
        // browser pseudo-state for the rest of the document lifetime.
        if(visual)css+=`${actual},${preview},${pointer}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${actual},${preview},${pointer}{${motion}}}`;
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
