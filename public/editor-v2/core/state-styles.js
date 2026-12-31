import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {youtubeFeedDefaults,youtubeFeedIssue} from './authored-youtube-feed.js?v=20261222-res013-font-registry-v2&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&twitch-adaptive=v7&yts=L';
import {liveDefaults,liveIssue} from './authored-live-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1';
import {getProperty} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {normalizeInspectorValue} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {resolveResponsiveValue,normalizeResponsive,isSafeResponsivePropertyKey} from './responsive.js?v=20261203-editor-components-responsive-v2';
import {normalizeScheduleConfig} from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';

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
const MEDIA_STATES=Object.freeze(['media-error']);
const YOUTUBE_FEED_STATES=Object.freeze(['loading','ready','empty','unavailable']);
const YOUTUBE_COUNTER_STATES=Object.freeze(['loading','fresh','stale','unavailable']);
const SCHEDULE_STATES=Object.freeze(['loading','ready','empty','unavailable']);
const scheduleStateShape=(node,state)=>node?.type==='schedule'&&SCHEDULE_STATES.includes(state);
function scheduleStatesFor(node){
  if(node?.type!=='schedule'||node.accessibility?.decorative===true)return [];
  try{normalizeScheduleConfig(node.props?.schedule??{});return SCHEDULE_STATES}catch{return []}
}
const scheduleState=(node,state)=>scheduleStatesFor(node).includes(state);
const YOUTUBE_EXTRA_STATES=Object.freeze(['ready','empty']);
const youtubeType=node=>node?.type==='youtubefeed'&&node.metadata?.contentVersion===1;
function youtubeStatesFor(node){
  if(!youtubeType(node)||node.accessibility?.decorative===true)return [];
  const props={...youtubeFeedDefaults(node.type),...node.props};
  if(youtubeFeedIssue(node.type,props))return [];
  return props.displayMode==='subscribers'?YOUTUBE_COUNTER_STATES:YOUTUBE_FEED_STATES;
}
const youtubeState=(node,state)=>youtubeStatesFor(node).includes(state);
// A mode switch may retain styles for the other mode, but never emits them
// on the wrong widget or exposes them as editable in its current mode.
const youtubeStateShape=(node,state)=>youtubeType(node)&&(YOUTUBE_FEED_STATES.includes(state)||YOUTUBE_COUNTER_STATES.includes(state));
const collectionMediaType=node=>['gallery','carousel'].includes(node?.type)&&(node.metadata?.contentVersion===1||!!node.props?.contentModel);
const mediaType=node=>['image','video','audio'].includes(node?.type)||collectionMediaType(node);
const nativeMedia=node=>mediaType(node)&&node.accessibility?.decorative!==true&&node.props?.decorative!==true;
const LIVE_EXTRA_STATES=Object.freeze(['unknown','live','not_listed','fresh','stale','unavailable']);
function liveStatesFor(node){
  if(node?.metadata?.contentVersion!==1)return [];
  if(['live','streamcount'].includes(node.type))return [...LIVE_COMMON_STATES,...LIVE_STREAM_STATES];
  if(['followers','subs'].includes(node.type))return [...LIVE_COMMON_STATES,...LIVE_AGGREGATE_STATES];
  return [];
}
const nativeLive=node=>liveStatesFor(node).length>0&&node.accessibility?.decorative!==true&&!liveIssue(node.type,{...liveDefaults(node.type),...node.props});
const liveState=(node,state)=>liveStatesFor(node).includes(state);
export const STATE_IDS=Object.freeze(['expanded','collapsed','hover','active','focus-visible',...FORM_STATES,'selected','disabled','checked',...LIVE_EXTRA_STATES,...MEDIA_STATES,...YOUTUBE_EXTRA_STATES]);
const DEVICES=['desktop','tablet','mobile'];
const scopeIds=registry=>registry===undefined?DEVICES:isCompiledAuthoredBreakpointRegistry(registry)?registry.ids:[];
function requireScopeIds(registry){const ids=scopeIds(registry);if(!ids.length)throw Error('Érvénytelen szerkesztett töréspont-regiszter.');return ids;}
const LEGACY_STATES=['hover','focus-visible'];
const NEW_STATES=['expanded','collapsed','active',...FORM_STATES,'selected','disabled','checked',...LIVE_EXTRA_STATES,...MEDIA_STATES,...YOUTUBE_EXTRA_STATES];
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
  return [...LEGACY_STATES,...(isNativeAction(node)?['active']:[]),...(isNativeDisclosure(node)?['expanded','collapsed']:[]),...(isNativeForm(node)?[...FORM_STATES,'checked']:[]),...(nativeSelected(node)?['selected']:[]),...(nativeDisabled(node)?['disabled']:[]),...(nativeLive(node)?liveStatesFor(node):[]),...(nativeMedia(node)?MEDIA_STATES:[]),...youtubeStatesFor(node),...scheduleStatesFor(node)];
}
const permittedStateShape=(node,state)=>LEGACY_STATES.includes(state)||(state==='active'&&activeType(node))||(['expanded','collapsed'].includes(state)&&expandedType(node))||((FORM_STATES.includes(state)||state==='checked')&&formType(node))||(state==='selected'&&selectedType(node))||(state==='disabled'&&disabledType(node))||liveState(node,state)||youtubeStateShape(node,state)||scheduleStateShape(node,state)||(MEDIA_STATES.includes(state)&&mediaType(node));
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const hasAuthoredStateScope=node=>Object.values(node?.states||{}).some(value=>record(value)&&Object.keys(value).some(key=>key.startsWith('bp_')));
const MOTION_KEYS=new Set(['rotate','scale','transformOrigin','translate']);

/** The editor and mutation/rendering paths share the registry's node filter. */
export function listStateProperties(node){
  return STATE_PROPERTY_IDS.map(getProperty).filter(property=>property&&(!node?.type||!Array.isArray(property.appliesTo)||property.appliesTo.includes(node.type)));
}

export function normalizeStatePatch(node,state,device,patch,registry){
  if(!listNodeStates(node).includes(state)||!requireScopeIds(registry).includes(device))throw new Error('Érvénytelen állapot vagy nézet ezen az elemen.');
  return patchStateStyles(node,state,device,patch,registry);
}
function authoredStateScopes(value,state,registry){
  const ids=requireScopeIds(registry),source=value===undefined?{}:value;if(!record(source))throw Error('Érvénytelen interaktív állapotérték.');
  const output={};for(const key of Reflect.ownKeys(source)){
    const descriptor=Object.getOwnPropertyDescriptor(source,key);
    if(typeof key!=='string'||descriptor?.enumerable!==true||!Object.hasOwn(descriptor,'value'))throw Error('Érvénytelen interaktív állapotérték.');
    const item=descriptor.value;
    if(ids.includes(key)){if(!registry.isValidResponsiveMap({[key]:item}))throw Error('Érvénytelen interaktív állapotérték.');output[key]={...item};}
    else if(LEGACY_STATES.includes(state)&&isSafeResponsivePropertyKey(key)&&(typeof item==='string'&&item.trim()||typeof item==='number'&&Number.isFinite(item)))output[key]=item;
    else throw Error('Érvénytelen interaktív állapotérték.');
  }
  for(const scope of ids)if(!Object.hasOwn(output,scope))output[scope]={};
  return output;
}
function patchStateStyles(node,state,device,patch,registry){
  if(registry===undefined&&hasAuthoredStateScope(node))throw Error('Szerkesztett állapothoz töréspont-regiszter szükséges.');
  if(registry!==undefined&&(!record(patch)||Reflect.ownKeys(patch).some(key=>typeof key!=='string'||Object.getOwnPropertyDescriptor(patch,key)?.enumerable!==true||!Object.hasOwn(Object.getOwnPropertyDescriptor(patch,key),'value'))))throw Error('Érvénytelen interaktív állapotérték.');
  const responsive=registry===undefined?{...node.states?.[state],...normalizeResponsive(node.states?.[state])}:authoredStateScopes(node.states?.[state],state,registry);
  const properties=listStateProperties(node);
  for(const [key,value] of Object.entries(patch||{})){
    const property=properties.find(item=>item.key===key);if(!property)throw new Error('Ez a mező nem használható interaktív állapotban ezen az elemen.');
    if(value===undefined)delete responsive[device][key];else responsive[device][key]=normalizeInspectorValue(property,value);
  }
  return {...node.states,[state]:responsive};
}
export function validateStateStyles(node,registry){
  const ids=requireScopeIds(registry);
  if(registry===undefined&&hasAuthoredStateScope(node))throw Error('Szerkesztett állapothoz töréspont-regiszter szükséges.');
  if(registry!==undefined&&!record(node.states))throw Error('Érvénytelen interaktív állapotérték.');
  if(node.metadata?.stateVersion!==1){
    if(registry!==undefined&&Object.values(node.states||{}).some(value=>record(value)&&Object.keys(value).some(scope=>ids.includes(scope)&&!DEVICES.includes(scope))))throw Error('Szerkesztett állapothoz verzió szükséges.');
    return;
  }
  // Older versioned documents may retain direct legacy hover/focus values.
  // New states accept only typed responsive scopes, never arbitrary selector
  // or legacy CSS fields. A link temporarily missing its destination can keep
  // previously authored active values until repaired, without emitting CSS.
  for(const [state,value] of Object.entries(node.states||{})){
    if(state==='focus'){if(registry!==undefined&&record(value)&&Object.keys(value).some(scope=>ids.includes(scope)))throw Error('A korábbi fókuszmező nem lehet szerkesztett töréspontfüggő.');continue;}
    if(!permittedStateShape(node,state))throw new Error('Érvénytelen interaktív állapot ezen az elemen.');
    if(NEW_STATES.includes(state)){
      if(!record(value)||Object.keys(value).some(scope=>!ids.includes(scope)))throw new Error('Érvénytelen interaktív állapotérték.');
      for(const scope of Object.keys(value))if(!record(value[scope]))throw new Error('Érvénytelen interaktív állapotérték.');
    }
    for(const device of ids)patchStateStyles(node,state,device,value?.[device]||{},registry);
  }
}

// Resolve the closest valid override, not a malformed legacy value that masks
// a usable desktop/tablet state. Versioned Save/Publish still reject invalid
// data; public rendering is defensive and cannot emit arbitrary declarations.
function resolveStateValue(responsive,property,device,registry){
  const cascade=registry===undefined?DEVICES.slice(0,DEVICES.indexOf(device)+1).reverse():registry.cascadeForScope(device);
  for(const scope of cascade){
    const resolved=registry===undefined?resolveResponsiveValue(responsive,property.key,scope):registry.resolveResponsiveValue(responsive,property.key,scope);
    if(resolved.source!==scope)continue;
    try{return normalizeInspectorValue(property,resolved.value)}catch{}
  }
  return '';
}
function stateDeclarations(node,state,device,intensity=1,registry){
  let visual='',motion='';
  const responsive=node.states?.[state];
  for(const property of listStateProperties(node)){
    const normalized=resolveStateValue(responsive,property,device,registry);if(normalized==='')continue;
    const key=property.key.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
    let value=normalized;
    if(intensity===0.5){
      const half=(raw,unit)=>{const match=new RegExp('^([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))('+unit+')$').exec(raw);return match?String(Number(match[1])*.5)+match[2]:raw;};
      if(property.key==='scale'&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(value)))value=String(1+(Number(value)-1)*.5);
      if(property.key==='rotate')value=half(String(value),'deg');
      if(property.key==='translate')value=String(value).split(/\s+/).map(item=>half(item,'px|%')).join(' ');
    }
    const declaration=`${key}:${value}!important;`;
    if(MOTION_KEYS.has(property.key))motion+=declaration;
    else visual+=declaration;
  }
  return {visual,motion};
}
export function hasStateStyles(node,state,device='desktop',registry){
  if(!listNodeStates(node).includes(state)||!scopeIds(registry).includes(device))return false;
  if(registry!==undefined||hasAuthoredStateScope(node))try{validateStateStyles(node,registry)}catch{return false;}
  if(state==='focus-visible'&&typeof node?.states?.focus?.outlineColor==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(node.states.focus.outlineColor))return true;
  if(node?.metadata?.stateVersion!==1)return false;
  const {visual,motion}=stateDeclarations(node,state,device,1,registry);return Boolean(visual||motion);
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
// A checked appearance belongs to each native choice label, not to the
// entire form. Exact immediate form/mount and field paths prevent a second or
// nested form from inheriting the authored state. Canvas uses an inert
// unnamed visual mirror, whose default/explicit checked property is native.
function checkedFormSelectors(base,{canvasOnly=false}={}){
  const layers=[`${base} > :where(.creator-content-host) > :where(.creator-form-preview) > :where(.creator-form-appearance-preview)`];
  if(!canvasOnly)layers.unshift(`${base} > :where(.creator-public-form) > :where(form.creator-form)`);
  const checked=':has(> input:is([type="checkbox"],[type="radio"]):checked)';
  return layers.flatMap(form=>[
    `${form} > :where(.creator-form-field) > label.creator-form-checkbox${checked}`,
    `${form} > :where(.creator-form-radio-group) > label.creator-form-radio-option${checked}`,
    `${form} > :where(.creator-form-checkbox-group) > label.creator-form-checkbox-option${checked}`,
    `${form} > :where(.creator-form-consent-wrap) > label.creator-form-consent${checked}`
  ]).join(',');
}
function liveWidgetSelectors(base,node,state=null){
  // Match exactly the immediate bound widget of this Page Model node. The
  // protected Canvas host is the only alternate wrapper; no nested widget or
  // author-controlled selector can opt into a provider-derived visual state.
  const widget=`.creator-live-widget[data-creator-live-type="${node.type}"][data-creator-live-node="${node.id}"]${state?`[data-creator-live-state="${state}"]`:''}`;
  return `${base} > ${widget},${base} > :where(.creator-content-host) > ${widget}`;
}
function youtubeWidgetSelectors(base,node,state=null){
  const counter=node.props?.displayMode==='subscribers';
  const widget=counter?`.creator-youtube-counter[data-creator-youtube-counter][data-youtube-counter-node="${node.id}"]`:`.creator-youtube-feed[data-creator-youtube-feed][data-youtube-feed-node="${node.id}"]`;
  const marker=state?`[data-youtube-${counter?'counter-':''}state="${state}"]`:'';
  return `${base} > ${widget}${marker},${base} > :where(.creator-content-host) > ${widget}${marker}`;
}
// A collapsed disclosure is a real mounted native group with no open
// immediate member. Merely lacking an open member is insufficient: invalid,
// empty or nested markup must never masquerade as a closed widget.
function disclosureMembers(node){
  if(node.type==='modal')return ['> :where(.creator-modal) > :where(dialog.creator-modal-dialog)','> :where(.creator-content-host) > :where(.creator-modal) > :where(dialog.creator-modal-dialog)'];
  const group=node.metadata?.contentVersion===1?'.creator-accordion':'.visual-structured-accordion';
  const host=node.metadata?.contentVersion===1?'.creator-content-host':'.structured-preview';
  return [`> :where(${group}) > :where(details)`,`> :where(${host}) > :where(${group}) > :where(details)`];
}
function collapsedSelector(base,node,{preview=false}={}){
  const members=disclosureMembers(node);
  if(preview){
    // Modal Canvas intentionally has only an inert, validated trigger mirror
    // (no dialog, no activation). This explicit appearance preview may style
    // it, but a missing/invalid public dialog never matches the actual state.
    if(node.type==='modal'){
      const mirror=':where(.creator-modal.creator-modal-preview[data-creator-modal-preview="1"])';
      const wrappers=[`> ${mirror}`,`> :where(.creator-content-host) > ${mirror}`];
      const previewMembers=[...members,...wrappers.map(wrapper=>wrapper+' > :where(.creator-modal-trigger)')];
      return `${base}:where(:has(${previewMembers.join(',')})):where(:not(:has(${wrappers.map(wrapper=>wrapper+' > .creator-modal-preview-issue').join(',')})))`;
    }
    return `${base}:where(:has(${members.join(',')}))`;
  }
  // Match expanded/hover/focus specificity. The zero-specificity condition
  // excludes any open direct member, while the first :has proves one closed
  // member exists. A nested group's own open/closed state is irrelevant.
  return `${base}:has(${members.map(member=>member+':not([open])').join(',')}):where(:not(:has(${members.map(member=>member+'[open]').join(',')})))`;
}
// Collection media styles belong to each native item, not the entire track,
// controls, thumbnails or lightbox. Only exact renderer paths are eligible.
function collectionMediaPaths(node){
  const authored=node.metadata?.contentVersion===1;
  if(authored)return {group:'.creator-'+node.type,wrapper:'.creator-content-host',item:'figure:not([data-creator-media-decorative="1"])',image:':scope > img, :scope > picture > img, :scope > button.creator-image-zoom > img, :scope > button.creator-image-zoom > picture > img'};
  if(node.type==='gallery')return {group:'.visual-structured-gallery',wrapper:'.structured-preview',item:'button.visual-gallery-thumb',image:':scope > img'};
  return {group:'.visual-structured-carousel',track:'.visual-carousel-track',wrapper:'.structured-preview',item:'article.visual-carousel-slide',image:':scope > img'};
}
function collectionItemSelectors(base,node,{preview=false}={}){
  const {group,track,wrapper,item,image}=collectionMediaPaths(node);
  const suffix=preview?':has('+image.split(', ').map(path=>path.replace(':scope','')+'[src]:not([src=""])').join(',')+')':'[data-creator-media-state="error"]';
  const itemPath=`> :where(${group})${track?' > :where('+track+')':''} > ${item}${suffix}`;
  return [`${base} ${itemPath}`,`${base} > :where(${wrapper}) ${itemPath}`].join(',');
}
function actualSelector(selector,node,state){
  const base=`${selector}:not([data-editor-state])`;
  if(liveState(node,state))return liveWidgetSelectors(base,node,state);
  if(youtubeState(node,state))return youtubeWidgetSelectors(base,node,state);
  if(scheduleState(node,state))return `${base}[data-creator-schedule-state="${state}"],${base}:has(> :where(.schedule-preview-host)[data-creator-schedule-state="${state}"])`;
  if(state==='checked')return checkedFormSelectors(base);
  if(state==='media-error')return collectionMediaType(node)?collectionItemSelectors(base,node):`${base}[data-creator-media-state="error"]`;
  if(state==='selected')return selectedTabSelectors(base,node);
  if(state==='disabled')return `${base}:is(button:disabled,[data-preview-native-disabled="1"])`;
  if(FORM_STATES.includes(state))return `${base}:has(> :where(.creator-public-form)[data-creator-form-state="${state}"])`;
  if(state==='active')return `${base}:where(button:not(:disabled),a[href]):active:where(:not([data-creator-touch-input]))`;
  if(state==='collapsed')return collapsedSelector(base,node);
  if(state==='expanded'){
    if(node.type==='modal')return `${base}:has(> :where(.creator-modal) > :where(dialog.creator-modal-dialog)[open])`;
    const group=node.metadata?.contentVersion===1?'.creator-accordion':'.visual-structured-accordion';
    const host=node.metadata?.contentVersion===1?'.creator-content-host':'.structured-preview';
    return `${base}:has(> :where(${group}) > :where(details)[open],> :where(${host}) > :where(${group}) > :where(details)[open])`;
  }
  return `${base}:${state}`;
}
export function buildStateStyles(page,device='desktop',{authorStatic=false,intensity=1,registry}={}){
  let css='';
  if(!scopeIds(registry).includes(device))return css;
  for(const node of Object.values(page?.nodes||{})){
    if(node?.metadata?.stateVersion!==1||typeof node.id!=='string'||!/^[-\w]+$/.test(node.id))continue;
    if(registry!==undefined||hasAuthoredStateScope(node))try{validateStateStyles(node,registry)}catch{continue;}
    for(const state of STATE_IDS){
      if(!listNodeStates(node).includes(state))continue;
      const {visual,motion:authoredMotion}=stateDeclarations(node,state,device,intensity,registry),motion=authorStatic?'':authoredMotion;
      if(!visual&&!motion)continue;
      const selector=`.creator-state-enabled[data-node-id="${node.id}"]`;
      const previewBase=`${selector}[data-editor-state="${state}"]`;
      const preview=liveState(node,state)?liveWidgetSelectors(previewBase,node):youtubeState(node,state)?youtubeWidgetSelectors(previewBase,node):state==='selected'?selectedTabSelectors(previewBase,node):state==='checked'?checkedFormSelectors(previewBase,{canvasOnly:true}):state==='collapsed'?collapsedSelector(previewBase,node,{preview:true}):state==='media-error'&&collectionMediaType(node)?collectionItemSelectors(previewBase,node,{preview:true}):previewBase;
      const actual=actualSelector(selector,node,state);
      // Actual mouse hover is capability-gated so tapping a touch screen cannot
      // stick a native hover style. Explicit Editor preview works on touch too.
      // State transforms (including transform-origin) are opt-in only when
      // reduced motion is not requested; colors, borders and focus cues remain.
      if(state==='hover'){
        if(visual)css+=`${preview}{${visual}}@media (hover: hover){${actual}{${visual}}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}}@media (hover: hover) and (prefers-reduced-motion: no-preference){${actual}{${motion}}}`;
      }else if(liveState(node,state)||youtubeState(node,state)||scheduleState(node,state)){
        // A live-data visual preview never changes the actual observation or
        // triggers a provider request. Public styles follow only the runtime's
        // validated observation marker, including its stale/expiry transitions.
        if(visual)css+=`${preview},${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview},${actual}{${motion}}}`;
      }else if(state==='checked'||state==='selected'){
        // Match the native choice label or active tab only. The existing
        // browser keyboard/selection runtime remains the sole state owner.
        if(visual)css+=`${preview},${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview},${actual}{${motion}}}`;
      }else if(state==='disabled'){
        // Disabled styling belongs to a native disabled button; Canvas uses a
        // private visual marker so the editing wrapper remains selectable.
        if(visual)css+=`${preview}{${visual}}${actual}{${visual}}`;
        if(motion)css+=`@media (prefers-reduced-motion: no-preference){${preview}{${motion}}${actual}{${motion}}}`;
      }else if(state==='media-error'||state==='expanded'||state==='collapsed'||FORM_STATES.includes(state)){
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
// Native media errors are observed on the immediate authored media only. No
// probe, fetch, retry, autoplay or source changes. The observer never persists
// a marker in Page Model, never interprets a missing source as a failed load,
// and cannot mistake a nested image, video poster or caption track for failure.
const MEDIA_OBSERVERS=new WeakMap();
function observedMedia(host,type,authored){
  if(authored){
    const content=host.querySelector(':scope > .creator-content-host')||host;
    if(type==='image')return content.querySelector(':scope > figure.creator-authored-image > .creator-image-frame > img, :scope > figure.creator-authored-image > .creator-image-frame > picture > img');
    return content.querySelector(`:scope > ${type}`);
  }
  // The standard palette also serves previously created legacy media nodes.
  // Their own native control is the outer public element, or one of the
  // exact caption/picture paths created by the legacy public/Canvas renderer.
  const content=host.querySelector(':scope > .media-preview');
  if(content){
    if(type==='image')return content.querySelector(':scope > img, :scope > picture > img, :scope > figure.legacy-image-figure > img, :scope > figure.legacy-image-figure > picture > img');
    return content.querySelector(`:scope > ${type}`);
  }
  if(host.localName===(type==='image'?'img':type))return host;
  if(type==='image'&&host.matches('picture.visual-image'))return host.querySelector(':scope > img.visual-image');
  if(type==='image'&&host.matches('figure.visual-image-figure'))return host.querySelector(':scope > span > img.visual-image, :scope > span > picture > img.visual-image');
  return null;
}
function mediaFailed(media){
  if(media.localName==='img')return Boolean(media.currentSrc||media.getAttribute('src'))&&media.complete&&media.naturalWidth===0;
  // MEDIA_ERR_ABORTED is user cancellation, not content failure.
  return [2,3,4].includes(media.error?.code);
}
function syncMediaState(observer,{clear=false}={}){
  const {host,media}=observer;
  if(!host.contains(media)||observedMedia(host,observer.type,observer.authored)!==media)return;
  if(!clear&&mediaFailed(media))host.dataset.creatorMediaState='error';
  else delete host.dataset.creatorMediaState;
}
const COLLECTION_MEDIA_OBSERVERS=new WeakMap();
function collectionEntries(host,node){
  const {group,track,wrapper,item,image}=collectionMediaPaths(node);
  const groupHost=host.querySelector(':scope > '+wrapper+' > '+group)||host.querySelector(':scope > '+group);
  const container=track?groupHost?.querySelector(':scope > '+track):groupHost;
  if(!container)return [];
  return [...container.querySelectorAll(':scope > '+item)].map(item=>({item,media:item.querySelector(image)}));
}
function syncCollectionMedia(observer,{clear=false}={}){
  const {host,node,item,media}=observer;
  if(!host.contains(item)||!collectionEntries(host,node).some(entry=>entry.item===item&&entry.media===media))return;
  if(!clear&&mediaFailed(media))item.dataset.creatorMediaState='error';
  else delete item.dataset.creatorMediaState;
}
function bindCollectionMedia(host,node){
  for(const {item,media} of collectionEntries(host,node)){
    if(!media){delete item.dataset.creatorMediaState;continue;}
    let observer=COLLECTION_MEDIA_OBSERVERS.get(media);
    if(!observer){
      observer={host,node,item,media};COLLECTION_MEDIA_OBSERVERS.set(media,observer);
      for(const event of ['error','load'])media.addEventListener(event,e=>{if(e.target===media)syncCollectionMedia(observer)});
      media.addEventListener('abort',e=>{if(e.target===media)syncCollectionMedia(observer,{clear:true})});
    }else Object.assign(observer,{host,node,item});
    syncCollectionMedia(observer);
  }
}
function bindMediaStates(root,page){
  for(const node of Object.values(page?.nodes||{})){
    if(!nativeMedia(node)||node.metadata?.stateVersion!==1||!node.states?.['media-error']||typeof node.id!=='string'||!/^[-\w]+$/.test(node.id))continue;
    const host=root.querySelector(`.creator-state-enabled[data-node-id="${node.id}"]`);if(!host)continue;
    if(collectionMediaType(node)){bindCollectionMedia(host,node);continue;}
    const authored=node.metadata?.contentVersion===1,media=observedMedia(host,node.type,authored);if(!media){delete host.dataset.creatorMediaState;continue}
    let observer=MEDIA_OBSERVERS.get(media);
    if(!observer){
      observer={host,media,type:node.type,authored};MEDIA_OBSERVERS.set(media,observer);
      // Direct listeners (error does not bubble). Ignore dispatched events on
      // unrelated descendants and inspect native media properties on error.
      for(const event of ['error','load','loadedmetadata','canplay'])media.addEventListener(event,e=>{if(e.target===media)syncMediaState(observer)});
      for(const event of ['emptied','loadstart','abort'])media.addEventListener(event,e=>{if(e.target===media)syncMediaState(observer,{clear:true})});
    }else{observer.host=host;observer.type=node.type;observer.authored=authored}
    // Covers cached image success/failure before the listeners were installed.
    syncMediaState(observer);
  }
}
export function applyStateStyles(root,page,device,registry){
  let sheet=root.querySelector(':scope > style[data-creator-states]');if(!sheet){sheet=document.createElement('style');sheet.dataset.creatorStates='1';root.append(sheet)}sheet.textContent=buildStateStyles(page,device,{authorStatic:authorReducedMotion(root),intensity:siteMotionFactor(root),registry});bindMediaStates(root,page);
}
