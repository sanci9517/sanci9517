import {FAMILY_SLOT_LIMITS} from './component-family-slot-schema.js?v=20261231-family-slot-schema-v4';
import {isCompiledAuthoredBreakpointRegistry,compileAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
import {normalizeContainerResponsive} from './container-responsive.js?v=20261222-res013-font-registry-v2&yts=L';
import {normalizePageViewTransition} from './page-view-transition.js?v=20261222-res013-font-registry-v2&yts=L';
/*
 * Versioned site-owned component snapshots and pinned instance change guards.
 * Canonical sorted-key comparison follows the deterministic JSON concept in
 * fast-json-stable-stringify 2.1.0 (MIT, upstream index.js and LICENSE reviewed).
 * This is a new bounded data-only implementation, no upstream runtime/code.
 */
import {createDocument,createNode,createPage,getPage,getNode,canContain,normalizeRichText} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {assertValidEditorDocument} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {hasPublicNodeCapability} from './capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v3';
import {FAMILY_SLOT_KINDS,componentFamilySlotField,componentFamilyStyleDescriptor,isKnownComponentFamilySlotField,isComponentFamilySlotNode} from './component-family-slot-fields.js?v=20261230-typed-slots-v10';
import {CONTENT_FIELDS,STRUCTURAL_TYPES,normalizeContentField,isAuthoredContent} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {normalizeScheduleConfig,createDefaultScheduleConfig} from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {STYLE_MAP} from './canvas-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {LAYOUT_TYPES,LAYOUT_PRESETS,LAYOUT_VERSION} from './layout-presets.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {listProperties} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {validateInspectorStyleContract,trackInspectorStylePatch} from './inspector-style-contract.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {normalizeInspectorValue} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {normalizeAccessibility} from './accessibility.js?v=20261203-editor-functional-batch-v1';
import {normalizeFormAppearance} from './form-appearance.js?v=20261222-res013-font-registry-v2&checked-choice=v1';
import {normalizeDividerStyle} from './decorative-elements.js?v=20261222-res013-font-registry-v2&yts=L';
import {normalizeCardContent} from './card-content.js?v=20261222-res013-font-registry-v2';
import {normalizeCountdownContent} from './countdown-content.js';
import {normalizeSocialLinks} from './social-links.js';
import {normalizeEmbedContent} from './creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {validateMotionKeyframes,remapPageMotionChains} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {STATE_IDS} from './state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MEDIA_ASSET_ID} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MAX_PAGE_NODE_COUNT,MAX_PAGE_HIERARCHY_DEPTH} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

export const LIBRARY_SNAPSHOT_MAX_BYTES=160_000;
const SNAPSHOT_FORMAT='sanci-editor-detached-block', CLIPBOARD_FORMAT='sanci-editor-node-clipboard';
const MAX_NODES=200,MAX_DEPTH=64,MAX_JSON_DEPTH=96;
const ID=/^[A-Za-z0-9_-]{1,120}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ANCHOR=/^[A-Za-z][\w-]{0,79}$/;
const VERSION=1,INSTANCE_KIND='pinned-instance';
const devices=['desktop','tablet','mobile'];
const forbidden=new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const fail=message=>{throw new Error(message)};
const validId=value=>typeof value==='string'&&ID.test(value)&&!forbidden.has(value);
const validName=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=160&&!/[\u0000-\u001f\u007f<>]/.test(value);
const keys=(value,allowed,label,required=[])=>{
  if(!plain(value)||Object.keys(value).some(key=>!allowed.includes(key))||required.some(key=>!Object.hasOwn(value,key)))fail('Érvénytelen komponensmező: '+label);
};

// Admission control before any model-specific lookup, object spread, property
// coercion or structuredClone. Only ordinary JSON records and bounded arrays,
// no accessors/symbols/prototype keys, executable/raw embed data or custom code.
function assertPlainJson(value,maxBytes=LIBRARY_SNAPSHOT_MAX_BYTES){
  const pending=[{value,depth:0}],seen=new Set();let items=0,chars=0;
  while(pending.length){
    const {value:v,depth}=pending.pop();
    if(++items>100_000||depth>MAX_JSON_DEPTH)fail('A komponens adatstruktúrája túl nagy vagy mély.');
    if(v===null||typeof v==='boolean')continue;
    if(typeof v==='number'){if(!Number.isFinite(v))fail('Érvénytelen szám a komponensben.');continue}
    if(typeof v==='string'){
      chars+=v.length;
      if(chars>maxBytes)fail(`A könyvtári adat túl nagy (${maxBytes/1000} KB).`);
      // These strings are stored data, never an HTML import. Reject executable
      // markup rather than preserving it in a reusable/importable record.
      if(/<\s*\/?\s*(?:script|iframe|object|embed|style|link|meta)\b/i.test(v))
        fail('Futtatható kód vagy HTML nem tárolható a komponenskönyvtárban.');
      continue;
    }
    if(!Array.isArray(v)&&!plain(v))fail('A komponens csak JSON-adatot tartalmazhat.');
    if(seen.has(v))fail('Ismétlődő vagy körkörös objektum a komponensben.');
    seen.add(v);
    if(Object.getOwnPropertySymbols(v).length)fail('Érvénytelen JSON-kulcs.');
    const descriptors=Object.getOwnPropertyDescriptors(v);
    for(const [key,descriptor] of Object.entries(descriptors)){
      if(Array.isArray(v)&&key==='length')continue;
      if(forbidden.has(key)||!descriptor.enumerable||!Object.hasOwn(descriptor,'value')||
         (Array.isArray(v)&&(!/^\d+$/.test(key)||Number(key)>=v.length)))fail('Tiltott vagy érvénytelen JSON-kulcs.');
      chars+=key.length;
      if(chars>maxBytes)fail(`A könyvtári adat túl nagy (${maxBytes/1000} KB).`);
      pending.push({value:descriptor.value,depth:depth+1});
    }
    if(Array.isArray(v)&&(v.length>100_000||Object.keys(v).length!==v.length))fail('Érvénytelen JSON-lista.');
  }
  if(new TextEncoder().encode(JSON.stringify(value)).length>maxBytes)fail(`A könyvtári adat túl nagy (${maxBytes/1000} KB).`);
}

function safeUrl(value,anchors,{allowAnchor=true,source=false}={}){
  if(typeof value!=='string')fail('Érvénytelen komponens-hivatkozás.');
  if(!value.trim())return;
  // Provider fields can also be known direct video/channel IDs, checked by
  // their own renderer contract. URLs always get the shared link validation.
  if(source&&!/^(?:https?:|\/|#|mailto:)/i.test(value)){
    if(!/^[A-Za-z0-9_@.-]{1,128}$/.test(value.trim()))fail('Érvénytelen szolgáltatói azonosító.');
    return;
  }
  const href=validatedLinkHref(value);
  if(href.startsWith('#')){
    if(!allowAnchor||!anchors.has(href.slice(1)))fail('A komponens ugróhivatkozása a kijelölt blokkon belülre mutasson.');
    return;
  }
  if(href.startsWith('mailto:'))return;
  let url;
  try{url=new URL(href,'https://library.invalid')}catch{fail('Érvénytelen komponens-hivatkozás.')}
  // No authenticated admin route or embedded signed/auth token URL. Decode
  // repeatedly to match existing editor-public media endpoint protections.
  let path=url.pathname;
  for(let i=0;i<10;i++){
    const normalized=new URL('/'+path.replace(/\\/g,'/').replace(/^\/+/,''),'https://library.invalid').pathname.replace(/\/{2,}/g,'/');
    if(/^\/(?:api(?:\/|$)|admin(?:[\/-]|$))/i.test(normalized))fail('Privát API vagy admin hivatkozás nem tárolható.');
    const next=decodeURIComponent(normalized);
    if(next===normalized)break;
    if(i===9)fail('Túlzottan kódolt hivatkozás.');
    path=next;
  }
  for(const key of url.searchParams.keys()){
    const normalized=key.toLowerCase().replace(/[-_]/g,'');
    if(/^(?:xamz|xgoog)/.test(normalized)||['token','accesstoken','refreshtoken','authtoken','idtoken','authorization','auth','secret','clientsecret','signature','sig','session','sessionid','sessiontoken','apikey','key','credential','credentials','password','passwd'].includes(normalized))
      fail('Aláírt vagy hitelesítési adatot tartalmazó URL nem tárolható.');
  }
}

const safeStyleKeys=new Set([...Object.keys(STYLE_MAP),...listProperties().filter(p=>p.responsive).map(p=>p.key),
  'background','border','radius','x','y','gridColumnStart','gridRowStart','justifySelf','backgroundAssetId','outlineColor']);
function validateStyle(style){
  if(!plain(style))fail('Érvénytelen komponensstílus.');
  for(const [key,value] of Object.entries(style)){
    if(!safeStyleKeys.has(key))fail('Ismeretlen komponensstílus: '+key);
    if(value===null||value==='')continue;
    if(key==='backgroundAssetId'){
      if(value!=='none'&&!(typeof value==='string'&&MEDIA_ASSET_ID.test(value)))fail('Érvénytelen Médiatár-azonosító.');
      continue;
    }
    if(typeof value==='number')continue;
    if(typeof value!=='string'||value.length>2048||/[\u0000-\u001f\u007f;{}<>\\]/.test(value)||
      /(?:url|image-set|cross-fade|image|expression)\s*\(|@import|\/\*/i.test(value))fail('Tiltott vagy érvénytelen komponensstílus.');
  }
}

const nodeKeys=['id','type','name','parentId','children','props','style','responsive','states','visibility','locked','component','dataBindings','interactions','accessibility','metadata'];
const versionKeys=['contentVersion','detachedBlockVersion','a11yVersion','stateVersion','templateVersion','basicContentVersion','editorContentVersion','decorativeVersion','spacerVersion','cardContentVersion','countdownVersion','socialLinksVersion','embedContentVersion'];
const allowedMetadata=[...versionKeys,'blockKind','blockTemplateId','inspectorStyleContract','motionKeyframes','layoutVersion','layoutPresetId','containerResponsive'];
function validateMetadata(node,{pageRoot=false,registry}={}){
  keys(node.metadata,pageRoot?[...allowedMetadata,'editorRootVersion']:allowedMetadata,'metadata');
  if(pageRoot&&node.metadata.editorRootVersion!==undefined&&node.metadata.editorRootVersion!==1)fail('Ismeretlen oldalgyökér-verzió.');
  validateMotionKeyframes(node,registry);normalizeContainerResponsive(node.metadata?.containerResponsive,node);
  if(Object.hasOwn(node.metadata,'layoutVersion')||Object.hasOwn(node.metadata,'layoutPresetId')){
    if(!LAYOUT_TYPES.includes(node.type)||node.metadata.layoutVersion!==LAYOUT_VERSION||
       (Object.hasOwn(node.metadata,'layoutPresetId')&&!LAYOUT_PRESETS.some(preset=>preset.id===node.metadata.layoutPresetId)))
      fail('Érvénytelen komponens-elrendezési verzió vagy minta.');
  }
  for(const name of versionKeys)if(Object.hasOwn(node.metadata,name)&&node.metadata[name]!==1)fail('Ismeretlen komponens- vagy tartalomverzió.');
  if(Object.hasOwn(node.metadata,'blockKind')&&!['component','custom'].includes(node.type))fail('Érvénytelen blokktípus.');
  if(Object.hasOwn(node.metadata,'blockTemplateId')&&node.type!=='component')fail('Érvénytelen sablonazonosító.');
  if(node.metadata.inspectorStyleContract!==undefined){
    keys(node.metadata.inspectorStyleContract,['version','fields'],'inspectorStyleContract',['version','fields']);
    if(!validateInspectorStyleContract(node,registry))fail('Érvénytelen Inspector-stílus szerződés.');
  }
}
function normalizeAnchor(node,anchors){
  keys(node.accessibility,['label','id','lang','decorative','ariaLabel','anchorId'],'accessibility');
  const a=node.accessibility;
  const id=a.id||a.anchorId;
  if(id){
    if(typeof id!=='string'||!ANCHOR.test(id)||anchors.has(id))fail('Hiányos vagy ismétlődő komponenshorgony.');
    anchors.add(id);
  }
  // Existing content attributes accept legacy aliases. Normalize only the
  // captured snapshot copy, so every inserted anchor is remapped consistently.
  const patch={};
  if(a.id!==undefined||a.anchorId!==undefined)patch.id=a.id??a.anchorId;
  if(a.label!==undefined||a.ariaLabel!==undefined)patch.label=a.label??a.ariaLabel;
  for(const key of ['lang','decorative'])if(a[key]!==undefined)patch[key]=a[key];
  node.accessibility=normalizeAccessibility({...node,accessibility:{}},patch,{});
  if(Object.keys(patch).length)node.metadata.a11yVersion=1;
}
function validateFields(fields,props,anchors){
  for(const [key,value] of Object.entries(props)){
    const field=fields.find(item=>item.key===key);
    if(!field)fail('Ismeretlen komponens-tartalommező: '+key);
    if(field.type==='repeater'){
      if(!Array.isArray(value)||value.length>40)fail('Érvénytelen komponenslista.');
      for(const row of value){
        if(!plain(row))fail('Érvénytelen komponenslista-elem.');
        validateFields(field.itemFields,row,anchors);
      }
    }else{
      if(!['table','asset'].includes(field.type)&&value!==null&&typeof value==='object')fail('Érvénytelen komponens-tartalomtípus.');
      props[key]=normalizeContentField(field,value);
      if(field.type==='url'||field.type==='media-url')safeUrl(value,anchors);
      else if(key==='source'&&typeof value==='string')safeUrl(value,anchors,{source:true});
    }
  }
}
function walkKnownUrls(value,anchors){
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
    if(['href','url','src','poster','imageSrc','actionHref','source'].includes(key)&&typeof item==='string')
      safeUrl(item,anchors,{source:key==='source'});
    else if(item&&typeof item==='object')walkKnownUrls(item,anchors);
  }
}
const plainTextFields=[{key:'text',type:'text',max:20000},{key:'content',type:'text',max:20000}];
const legacyTypes=new Set(['heading','text','button','link','badge','quote','icon','divider','spacer']);
const legacySpecialized={
  card:['cardContent',normalizeCardContent,'cardContentVersion'],
  countdown:['countdown',normalizeCountdownContent,'countdownVersion'],
  social:['socialLinks',normalizeSocialLinks,'socialLinksVersion'],
  embed:['embedContent',normalizeEmbedContent,'embedContentVersion'],
  divider:['decoration',normalizeDividerStyle,'decorativeVersion']
};
function validateProps(node,anchors){
  const p=node.props;
  if(!plain(p))fail('Érvénytelen komponens-tartalom.');
  if(node.type==='schedule'){
    keys(p,['schedule', 'text'],'schedule',['schedule']);
    if(p.text!==undefined)normalizeContentField(plainTextFields[0],p.text);
    keys(p.schedule,Object.keys(createDefaultScheduleConfig()),'schedule config');
    p.schedule=normalizeScheduleConfig(p.schedule);
    keys(node.dataBindings,['schedule'],'schedule binding',['schedule']);
    keys(node.dataBindings.schedule,['source','version'],'schedule binding',['source','version']);
    if(node.dataBindings.schedule.source!=='schedule_items'||node.dataBindings.schedule.version!==1)fail('Érvénytelen adásrend-kötés.');
    return;
  }
  keys(node.dataBindings,[],'dataBindings'); // no hidden query/API credentials
  if(node.type==='richtext'){
    keys(p,['richText'],'richText',['richText']);
    walkKnownUrls(p.richText,anchors);
    p.richText=normalizeRichText(p.richText);
    return;
  }
  if(node.type==='form'){
    if(!isAuthoredContent(node))fail('A régi űrlap nem használható komponenssablonként.');
    keys(p,['formId','formBindingVersion','formAppearance','ariaLabel','text'],'form');
    if(p.formId!==undefined&&p.formId!==''&&(typeof p.formId!=='string'||!UUID.test(p.formId)||p.formBindingVersion!==1))fail('Érvénytelen űrlapkötés.');
    if(p.formBindingVersion!==undefined&&p.formBindingVersion!==1)fail('Ismeretlen űrlapverzió.');
    if(p.ariaLabel!==undefined)normalizeContentField({type:'text',max:160},p.ariaLabel);
    if(p.text!==undefined)normalizeContentField(plainTextFields[0],p.text);
    if(p.formAppearance!==undefined)p.formAppearance=normalizeFormAppearance(p.formAppearance);
    return;
  }
  // An authored provider/widget uses typed fields. The visual preview may
  // keep default text as a harmless name; never allow unknown hidden props.
  if(isAuthoredContent(node)&&CONTENT_FIELDS[node.type]){
    if(['live','streamcount'].includes(node.type)&&p.channelLogin!==undefined&&p.channelLogin!==''&&
       (typeof p.channelLogin!=='string'||!/^[a-z0-9_]{1,25}$/i.test(p.channelLogin.trim())))fail('Érvénytelen Twitch-csatornanév.');
    const fields=[...CONTENT_FIELDS[node.type]];
    for(const field of plainTextFields)if(!fields.some(item=>item.key===field.key))fields.push(field);
    validateFields(fields,p,anchors);
    return;
  }
  if(Object.hasOwn(legacySpecialized,node.type)&&node.metadata[legacySpecialized[node.type][2]]===1){
    const [key,normalize]=legacySpecialized[node.type];
    keys(p,[key,'text'],'legacy content',[key]);
    if(p.text!==undefined)normalizeContentField(plainTextFields[0],p.text);
    walkKnownUrls(p[key],anchors);
    p[key]=normalize(p[key]);
    return;
  }
  if(STRUCTURAL_TYPES.includes(node.type)){
    validateFields(plainTextFields,p,anchors);
    return;
  }
  if(legacyTypes.has(node.type)){
    const fields=[...plainTextFields,...(CONTENT_FIELDS[node.type]||[]).filter(field=>!plainTextFields.some(item=>item.key===field.key))];
    if(node.type==='quote')fields.push({key:'attribution',type:'text',max:160});
    if(node.type==='icon')fields.push({key:'label',type:'text',max:160});
    validateFields(fields,p,anchors);
    return;
  }
  fail('Ez a régi elem még nem rendelkezik biztonságos komponenssémával: '+node.type);
}

/**
 * Shared browser/Worker admission for the persistent library. Site equality
 * is additionally derived from the server grant, never from payload alone.
 * Media/form UUID ownership must be checked by the registry route.
 * The returned snapshot is canonical: neutral source page ID, no old parent
 * ID, normalized accessibility and structured typed payloads. No page JSON,
 * master links, raw code or unknown fields can enter the stored registry.
 */
export function validateLibrarySnapshot(snapshot,siteId,targetRegistry){
  const authored=targetRegistry!==undefined;if(authored&&!isCompiledAuthoredBreakpointRegistry(targetRegistry))fail('Érvénytelen komponens töréspont-regiszter.');
  assertPlainJson(snapshot);
  keys(snapshot,['format','version','name','clipboard'],'snapshot',['format','version','name','clipboard']);
  if(snapshot.format!==SNAPSHOT_FORMAT||snapshot.version!==(authored?2:VERSION)||!validName(snapshot.name))fail('Érvénytelen vagy ismeretlen komponenssablon.');
  if(typeof siteId!=='string'||!siteId.trim()||siteId.length>160)fail('Hiányzó webhely-azonosító.');
  const raw=snapshot.clipboard;
  const clipboardKeys=['format','version','siteId','pageId','rootIds','nodes',...(authored?['documentRevision','pageRevision','registry']:[])];
  keys(raw,clipboardKeys,'clipboard',clipboardKeys);
  if(raw.format!==CLIPBOARD_FORMAT||raw.version!==(authored?2:VERSION)||raw.siteId!==siteId||
     !validId(raw.pageId)||!Array.isArray(raw.rootIds)||raw.rootIds.length!==1||!validId(raw.rootIds[0])||!plain(raw.nodes))
    fail('A komponens csak a létrehozó webhelyen használható.');
  let registry;
  if(authored){if(raw.registry===undefined||![raw.documentRevision,raw.pageRevision].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647)||!compareAuthoredBreakpointRegistries(raw.registry,targetRegistry.registry).compatibleForTransfer)fail('A komponens töréspontjai eltérnek.');registry=compileAuthoredBreakpointRegistry(raw.registry);}
  const scopes=registry?.ids??devices;
  const ids=Object.keys(raw.nodes);
  if(ids.length<1||ids.length>MAX_NODES||ids.some(id=>!validId(id)))fail('A komponens legfeljebb 200 érvényes elemből állhat.');
  const output=structuredClone(snapshot),c=output.clipboard,source=c.nodes,rootId=c.rootIds[0];
  const anchors=new Set(),visited=new Set();
  function visit(id,parent,depth){
    const node=validId(id)&&Object.hasOwn(source,id)?source[id]:null;
    keys(node,nodeKeys,'node',nodeKeys);
    if(!validId(id)||node.id!==id||typeof node.type!=='string'||!validName(node.name)||
      node.type==='root'||node.type==='code'||(node.parentId!==null&&!validId(node.parentId))||
      !hasPublicNodeCapability(node)||node.locked!==false||node.component!==null||
      !Array.isArray(node.children)||node.children.length>MAX_NODES||visited.has(id)||depth>MAX_DEPTH||
      (parent&&(node.parentId!==parent.id||!canContain(parent,node.type))))
      fail('A komponens sérült, zárolt, csatolt vagy nem támogatott elemet tartalmaz.');
    visited.add(id);
    validateMetadata(node,{registry});
    validateStyle(node.style);
    keys(node.responsive,scopes,'responsive',devices);
    for(const d of scopes)if(Object.hasOwn(node.responsive,d))validateStyle(node.responsive[d]);
    keys(node.visibility,scopes,'visibility',devices);
    for(const d of scopes)if(Object.hasOwn(node.visibility,d)&&typeof node.visibility[d]!=='boolean')fail('Érvénytelen láthatóság.');
    keys(node.states,[...STATE_IDS,'focus'],'states');
    for(const [key,state] of Object.entries(node.states)){
      if(!plain(state))fail('Érvénytelen állapotstílus.');
      for(const [k,v] of Object.entries(state)){
        if(scopes.includes(k))validateStyle(v);
        else validateStyle({[k]:v});
      }
    }
    normalizeAnchor(node,anchors);
    if(!Array.isArray(node.interactions)||node.interactions.some(item=>!plain(item)||!Object.hasOwn(source,item.targetId)))
      fail('Az oldalinterakció célja a komponensen belül legyen.');
    for(const childId of node.children)visit(childId,node,depth+1);
  }
  visit(rootId,null,0);
  if(visited.size!==ids.length)fail('A komponens árva elemet tartalmaz.');
  for(const node of Object.values(source))validateProps(node,anchors);
  source[rootId].parentId=null;
  c.pageId='library-snapshot';if(authored){c.documentRevision=0;c.pageRevision=0;c.registry=structuredClone(registry.registry);}
  output.name=output.name.trim();
  // Run the same canonical structural/typed node validators as editor/Save.
  const page=createPage({id:'library-validation',name:'Komponens',slug:'komponens'});
  const root=page.nodes[page.rootId];
  root.children=[rootId];source[rootId].parentId=root.id;
  Object.assign(page.nodes,source);
  if(authored)page.settings.authoredBreakpoints=structuredClone(registry.registry);
  try{const document=createDocument(page,{modern:true});document.siteId=siteId;assertValidEditorDocument(document,{registry});}
  finally{source[rootId].parentId=null;}
  assertPlainJson(output);
  return output;
}

/** Standalone own-site stored master/checkpoint validation. Unlike insertion,
 * this admits the master's own registry only when the caller's independent
 * feature gate permits V2; target geometry is checked separately. */
export function validateStoredLibrarySnapshot(snapshot,siteId,allowAuthored=false){
 assertPlainJson(snapshot);if(snapshot?.version===2){if(!allowAuthored||snapshot.clipboard?.registry===undefined)fail('Ismeretlen komponenssablon.');return validateLibrarySnapshot(snapshot,siteId,compileAuthoredBreakpointRegistry(snapshot.clipboard.registry));}
 return validateLibrarySnapshot(snapshot,siteId);
}
/** Data-only, same-site page-template transfer, deliberately sharing the
 * typed detached-library admission rules instead of accepting arbitrary page JSON.
 * Export detaches valid same-site component pins. Import never accepts a live pin.
 * Unsupported legacy content remains available in the original saved library. */
export const SAVED_TEMPLATE_TRANSFER_MAX_BYTES=200_000;
const PAGE_TEMPLATE_FORMAT='sanci-editor-page-template';
const pageTemplateCategories=['page','landing','creator','campaign','other'];
const PORTABLE_TEMPLATE_SITE='*';
const PORTABLE_PAGE_TYPES=new Set(['root','section','container','row','columns','flex','grid','stack','group','slot','heading','text','richtext','link','button','divider','spacer','card','list','table','tabs','accordion','badge','quote','icon','sanci-button','custom']);
const secretKey=key=>/^(?:owner(?:userid|id)|userid|auth(?:orization|entication|token)?|token|accesstoken|refreshtoken|idtoken|session(?:id|token)?|apikey|secret|clientsecret|password|passwd|credentials?|signature|sig|cookie|xamz.*|xgoog.*)$/i.test(key.replace(/[-_]/g,''));
function noTransferSecrets(value){
  const pending=[value];
  while(pending.length){
    const next=pending.pop();
    if(typeof next==='string'&&/^(?:https?:|mailto:|\/)/i.test(next.trim())){
      let url;try{url=new URL(next.trim(),'https://library.invalid')}catch{continue}
      if(url.username||url.password||[...url.searchParams.keys()].some(key=>secretKey(key)||key.toLowerCase()==='key'))fail('Hitelesítési adat nem vihető át sablonfájlban.');
    }else if(next&&typeof next==='object'){
      for(const [key,item] of Object.entries(next)){
        if(secretKey(key))fail('Privát vagy hitelesítési mező nem vihető át sablonfájlban.');
        pending.push(item);
      }
    }
  }
}
function portablePageDocument(raw,siteId,name,description,{exporting=false,targetRegistry}={}){
  const authored=targetRegistry!==undefined;if(authored&&!isCompiledAuthoredBreakpointRegistry(targetRegistry))fail('Érvénytelen sablon töréspont-regiszter.');
  assertPlainJson(raw,SAVED_TEMPLATE_TRANSFER_MAX_BYTES);
  noTransferSecrets(raw);
  const document=structuredClone(raw);
  keys(document,['type','schemaVersion','siteId','activePageId','pages','metadata','revision'],'page document',['type','schemaVersion','siteId','activePageId','pages','metadata']);
  if(document.type!=='sanci-page-document'||document.schemaVersion!==1||document.siteId!==siteId||!validId(document.activePageId)||!plain(document.pages)||Object.keys(document.pages).length!==1||!Object.hasOwn(document.pages,document.activePageId))fail('A sablon másik webhelyhez vagy Editor-sémához tartozik.');
  keys(document.metadata,[],'document metadata');
  const page=document.pages[document.activePageId];
  keys(page,['id','name','slug','status','metadata','settings','schemaVersion','rootId','nodes','revision'],'page',['id','name','slug','status','metadata','settings','schemaVersion','rootId','nodes']);
  if(page.id!==document.activePageId||page.schemaVersion!==1||!validId(page.rootId)||!plain(page.nodes)||!validName(page.name)||typeof page.slug!=='string')fail('Érvénytelen sablonoldal.');
  keys(page.metadata,['title','description','canonical','openGraph','viewTransition','motionChains'],'page metadata');
  normalizePageViewTransition(page.metadata.viewTransition);
  keys(page.metadata.openGraph??{},['title','description'],'openGraph');
  if(page.metadata.openGraph?.title!==undefined&&(typeof page.metadata.openGraph.title!=='string'||page.metadata.openGraph.title.length>120)||page.metadata.openGraph?.description!==undefined&&(typeof page.metadata.openGraph.description!=='string'||page.metadata.openGraph.description.length>300))fail('Érvénytelen Open Graph metaadat.');
  for(const key of ['title','description','canonical'])if(page.metadata[key]!==undefined&&typeof page.metadata[key]!=='string')fail('Érvénytelen oldalmetaadat.');
  keys(page.settings,['templateId','access','customCode',...(authored?['authoredBreakpoints']:[])],'page settings',['access','customCode',...(authored?['authoredBreakpoints']:[])]);
  let registry;if(authored){if(page.settings.authoredBreakpoints===undefined||!compareAuthoredBreakpointRegistries(page.settings.authoredBreakpoints,targetRegistry.registry).compatibleForTransfer)fail('A sablon töréspontjai eltérnek.');registry=compileAuthoredBreakpointRegistry(page.settings.authoredBreakpoints);}
  const scopes=registry?.ids??devices;
  keys(page.settings.customCode,['head','bodyStart','bodyEnd'],'customCode',['head','bodyStart','bodyEnd']);
  if(!['public','private','members'].includes(page.settings.access)||Object.values(page.settings.customCode).some(code=>code!==''))fail('Egyedi kód vagy nem támogatott hozzáférési beállítás nem vihető át.');
  if(!exporting&&(page.status!=='draft'||page.metadata.canonical||page.settings.templateId!==null))fail('Csak leválasztott, nem publikált sablonfájl importálható.');
  if(page.settings.templateId!==undefined&&page.settings.templateId!==null&&typeof page.settings.templateId!=='string')fail('Érvénytelen sablonhivatkozás.');
  const source=page.nodes,ids=Object.keys(source),anchors=new Set(),visited=new Set();
  if(!ids.length||ids.length>500||ids.some(id=>!validId(id)))fail('Érvénytelen sablonelem-lista.');
  function visit(id,parent,depth){
    const node=validId(id)&&Object.hasOwn(source,id)?source[id]:null;
    keys(node,nodeKeys,'page node',nodeKeys);
    const root=parent===null;
    if(node.id!==id||!validName(node.name)||typeof node.type!=='string'||(root?node.type!=='root'||node.parentId!==null:node.type==='root'||node.parentId!==parent.id||!canContain(parent,node.type))||node.type==='code'||(!root&&!hasPublicNodeCapability(node))||typeof node.locked!=='boolean'||!Array.isArray(node.children)||node.children.length>500||visited.has(id)||depth>MAX_DEPTH)fail('A sablon sérült vagy nem támogatott elemet tartalmaz.');
    if(node.component!==null){
      if(!exporting||!isLinkedComponentInstance(node)||node.component.siteId!==siteId)fail('Másik könyvtárhoz kapcsolt elem nem vihető át.');
      node.component=null;
    }
    visited.add(id);
    validateMetadata(node,{pageRoot:root,registry});
    validateStyle(node.style);
    keys(node.responsive,scopes,'responsive',devices);
    for(const device of scopes)if(Object.hasOwn(node.responsive,device))validateStyle(node.responsive[device]);
    keys(node.visibility,scopes,'visibility',devices);
    for(const device of scopes)if(Object.hasOwn(node.visibility,device)&&typeof node.visibility[device]!=='boolean')fail('Érvénytelen láthatóság.');
    keys(node.states,[...STATE_IDS,'focus'],'states');
    for(const state of Object.values(node.states)){
      if(!plain(state))fail('Érvénytelen állapotstílus.');
      for(const [key,value] of Object.entries(state))scopes.includes(key)?validateStyle(value):validateStyle({[key]:value});
    }
    normalizeAnchor(node,anchors);
    if(!Array.isArray(node.interactions)||node.interactions.some(item=>!plain(item)||!Object.hasOwn(source,item.targetId)))fail('Az oldalinterakció célja a sablonoldalon legyen.');
    for(const childId of node.children)visit(childId,node,depth+1);
  }
  visit(page.rootId,null,0);
  if(visited.size!==ids.length)fail('A sablon árva elemet tartalmaz.');
  for(const node of Object.values(source)){
    if(node.type==='root'){keys(node.props,[],'root props');keys(node.dataBindings,[],'root dataBindings')}
    else validateProps(node,anchors);
  }
  assertValidEditorDocument(document,{registry});
  // Fresh neutral page and node IDs on every transfer. An imported file never
  // updates an existing page or references the original component registry.
  const pageId=crypto.randomUUID(),idMap=new Map(ids.map(id=>[id,crypto.randomUUID()])),nodes={};
  for(const [oldId,node] of Object.entries(source)){
    const id=idMap.get(oldId);
    nodes[id]={...node,id,parentId:node.parentId===null?null:idMap.get(node.parentId),children:node.children.map(child=>idMap.get(child)),interactions:node.interactions.map(action=>({...action,targetId:idMap.get(action.targetId)}))};
  }
  const detachedPage={...page,id:pageId,name,slug:'mentett-sablon',status:'draft',rootId:idMap.get(page.rootId),nodes,revision:1,metadata:{title:name,description,canonical:'',openGraph:{},...(page.metadata.viewTransition!==undefined?{viewTransition:page.metadata.viewTransition}:{})},settings:{...page.settings,templateId:null}};
  const chains=remapPageMotionChains(page,idMap,registry);if(chains)detachedPage.metadata.motionChains=chains;
  const detached={type:'sanci-page-document',schemaVersion:1,siteId,activePageId:pageId,pages:{[pageId]:detachedPage},metadata:{},revision:1};
  assertValidEditorDocument(detached,{registry});
  assertPlainJson(detached,SAVED_TEMPLATE_TRANSFER_MAX_BYTES);
  return detached;
}
function assertCrossSitePortableDocument(document,allowedTypes=PORTABLE_PAGE_TYPES){
  const page=document?.pages?.[document.activePageId];
  if(!page||!page.nodes||Object.values(page.nodes).some(node=>!allowedTypes.has(node?.type)))fail('Ez az elem webhelyhez kötött adatot használ; csak általános tartalmú sablon osztható meg webhelyek között.');
  const pending=[document];
  while(pending.length){
    const value=pending.pop();
    if(Array.isArray(value)){pending.push(...value);continue}
    if(!value||typeof value!=='object')continue;
    for(const [key,item] of Object.entries(value)){
      if(key==='dataBindings'&&item&&typeof item==='object'&&Object.keys(item).length)fail('Űrlap-, média- vagy adatkapcsolatot használó sablon csak az eredeti webhelyen vihető át.');
      if(['formId','formBindingVersion','assetId','backgroundAssetId','imageAssetId','posterAssetId'].includes(key)&&item!==undefined&&item!==null&&item!==''&&item!==false)fail('Űrlap-, média- vagy adatkapcsolatot használó sablon csak az eredeti webhelyen vihető át.');
      if(typeof item==='string'&&/(?:^|\/)media\//i.test(item.trim()))fail('Médiatár-függőséget tartalmazó sablon csak az eredeti webhelyen vihető át.');
      if(item&&typeof item==='object')pending.push(item);
    }
  }
}
// The portable component envelope is deliberately distinct from an ordinary
// site-bound snapshot and the identity-preserving same-site checkpoint format.
// A portable transfer never carries the origin site, master or source node IDs.
export const PORTABLE_COMPONENT_TRANSFER_MAX_BYTES=LIBRARY_SNAPSHOT_MAX_BYTES+1024;
const PORTABLE_COMPONENT_FORMAT='sanci-editor-portable-component';
const PORTABLE_COMPONENT_TYPES=new Set([...PORTABLE_PAGE_TYPES,'component']);
function assertPortableComponent(snapshot){
  const nodes=Object.values(snapshot.clipboard.nodes);
  if(nodes.some(node=>!PORTABLE_COMPONENT_TYPES.has(node.type)||node.type==='root'))fail('Csak általános, webhelyfüggetlen komponensek vihetők át másik webhelyre.');
  // Reuse the established portable Page Model dependency contract. Typed
  // component validation separately rejects raw code, pins and unknown fields.
  assertCrossSitePortableDocument({activePageId:'transfer',pages:{transfer:{nodes:snapshot.clipboard.nodes}}},PORTABLE_COMPONENT_TYPES);
  noTransferSecrets(snapshot);
  for(const node of nodes){
    const pending=[node.props];
    while(pending.length){
      const value=pending.pop();
      if(!value||typeof value!=='object')continue;
      for(const [key,item] of Object.entries(value)){
        // A site-local route, email, provider or external link may encode
        // private information. Only validated in-component anchors travel.
        if(['href','url','src','poster','imageSrc','actionHref','source','link'].includes(key)&&typeof item==='string'&&item.trim()&&!item.startsWith('#'))fail('Külső vagy webhelyhez kötött hivatkozás nem vihető át.');
        if(item&&typeof item==='object')pending.push(item);
      }
    }
    const portableStyleData=JSON.stringify([node.style,node.responsive,node.states,node.metadata]);
    if(/var\s*\(/i.test(portableStyleData))fail('Webhelyi design token nem vihető át hordozható komponensben.');
    if(/(?:https?|mailto|data|blob):|\/\//i.test(portableStyleData))fail('Külső stílusigény nem vihető át hordozható komponensben.');
  }
}
function rebindPortableComponent(snapshot,siteId){
  // Reissue all structural IDs and interaction targets. Authored anchor names
  // remain internal to this snapshot; insertion will remap those as usual.
  const c=snapshot.clipboard,idMap=new Map(Object.keys(c.nodes).map(id=>[id,crypto.randomUUID()])),nodes={};
  for(const [oldId,node] of Object.entries(c.nodes)){
    const id=idMap.get(oldId);
    nodes[id]={...node,id,parentId:node.parentId===null?null:idMap.get(node.parentId),children:node.children.map(child=>idMap.get(child)),interactions:node.interactions.map(action=>({...action,targetId:idMap.get(action.targetId)}))};
  }
  return validateLibrarySnapshot({...snapshot,clipboard:{...c,siteId,pageId:'library-snapshot',rootIds:c.rootIds.map(id=>idMap.get(id)),nodes}},siteId);
}
export function createPortableComponentTransfer(snapshot,siteId){
  const verified=validateLibrarySnapshot(snapshot,siteId);
  assertPortableComponent(verified);
  const manifest={format:PORTABLE_COMPONENT_FORMAT,version:1,transferScope:'portable',snapshot:rebindPortableComponent(verified,PORTABLE_TEMPLATE_SITE)};
  return validatePortableComponentTransfer(manifest);
}
export function validatePortableComponentTransfer(input){
  assertPlainJson(input,PORTABLE_COMPONENT_TRANSFER_MAX_BYTES);
  keys(input,['format','version','transferScope','snapshot'],'portable component',['format','version','transferScope','snapshot']);
  if(input.format!==PORTABLE_COMPONENT_FORMAT||input.version!==1||input.transferScope!=='portable')fail('Érvénytelen hordozható komponensfájl.');
  const snapshot=validateLibrarySnapshot(input.snapshot,PORTABLE_TEMPLATE_SITE);
  if(snapshot.clipboard.pageId!==input.snapshot.clipboard.pageId)fail('A hordozható komponens forrásoldala nem semleges.');
  assertPortableComponent(snapshot);
  const manifest={format:PORTABLE_COMPONENT_FORMAT,version:1,transferScope:'portable',snapshot};
  assertPlainJson(manifest,PORTABLE_COMPONENT_TRANSFER_MAX_BYTES);
  return manifest;
}
export function materializePortableComponentTransfer(input,siteId){
  if(typeof siteId!=='string'||!siteId.trim()||siteId===PORTABLE_TEMPLATE_SITE)fail('Célwebhely szükséges.');
  return rebindPortableComponent(validatePortableComponentTransfer(input).snapshot,siteId);
}

function pageTemplateManifest(input,siteId,exporting,targetRegistry){
  const authored=targetRegistry!==undefined;
  assertPlainJson(input,SAVED_TEMPLATE_TRANSFER_MAX_BYTES);
  keys(input,['format','version','transferScope','siteId','schemaVersion','name','description','category','document'],'page template manifest',['format','version','siteId','schemaVersion','name','description','category','document']);
  const portable=input.transferScope==='portable';
  if(authored&&portable)fail('Szerkesztett töréspont-regiszter nem vihető más webhelyre.');
  if(input.transferScope!==undefined&&input.transferScope!=='portable')fail('Érvénytelen sablonmegosztási hatókör.');
  if(input.format!==PAGE_TEMPLATE_FORMAT||input.version!==(authored?2:1)||input.schemaVersion!==1||input.siteId!==(portable?PORTABLE_TEMPLATE_SITE:siteId)||typeof siteId!=='string'||!siteId.trim()||siteId.length>160||!validName(input.name)||typeof input.description!=='string'||input.description.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.description)||!pageTemplateCategories.includes(input.category))fail('Érvénytelen, másik webhelyhez tartozó vagy nem támogatott sablonfájl.');
  const name=input.name.trim(),description=input.description.trim();
  const document=portablePageDocument(input.document,portable?PORTABLE_TEMPLATE_SITE:siteId,name,description,{exporting,targetRegistry});
  if(portable)assertCrossSitePortableDocument(document);
  const manifest={format:PAGE_TEMPLATE_FORMAT,version:authored?2:1,...(portable?{transferScope:'portable'}:{}),siteId:portable?PORTABLE_TEMPLATE_SITE:siteId,schemaVersion:1,name,description,category:input.category,document};
  noTransferSecrets(manifest);
  assertPlainJson(manifest,SAVED_TEMPLATE_TRANSFER_MAX_BYTES);
  return manifest;
}
export function createSavedTemplateTransfer({siteId,schemaVersion,name,description,category,document},expectedSiteId,transferScope='site',targetRegistry){
  const authored=targetRegistry!==undefined;
  const portable=transferScope==='portable';
  if(transferScope!=='site'&&!portable)fail('Érvénytelen sablonmegosztási hatókör.');
  if(!document||document.siteId!==siteId)fail('A sablon másik webhelyhez vagy Editor-sémához tartozik.');
  return pageTemplateManifest({format:PAGE_TEMPLATE_FORMAT,version:authored?2:1,...(portable?{transferScope:'portable'}:{}),siteId:portable?PORTABLE_TEMPLATE_SITE:siteId,schemaVersion,name,description,category,document:portable?{...document,siteId:PORTABLE_TEMPLATE_SITE}:document},expectedSiteId,true,targetRegistry);
}
export function validateSavedTemplateTransfer(manifest,siteId,targetRegistry){return pageTemplateManifest(manifest,siteId,false,targetRegistry)}

// Deterministic sorted-key serialization for a change detector, not an
// authorization signature. Every actual stored subtree value participates,
// except the wrapper's parent ID and its link metadata.
function canonicalJson(value){
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
  return '{'+Object.keys(value).sort().filter(key=>value[key]!==undefined).map(key=>JSON.stringify(key)+':'+canonicalJson(value[key])).join(',')+'}';
}
function fingerprint(text){
  let a=2166136261,b=3335557771;
  for(let i=0;i<text.length;i++){const ch=text.charCodeAt(i);a=Math.imul(a^ch,16777619);b=Math.imul(b^ch,1597334677);}
  return 'fp1:'+text.length+':'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function subtree(page,rootId){
  const pending=[rootId],seen=new Set(),nodes=[];
  while(pending.length){
    const id=pending.pop(),node=getNode(page,id);
    if(!node||seen.has(id)||nodes.length>=MAX_NODES+1||!Array.isArray(node.children))fail('A példány hierarchiája sérült vagy túl nagy.');
    seen.add(id);nodes.push(node);
    for(let i=node.children.length-1;i>=0;i--)pending.push(node.children[i]);
  }
  return nodes;
}
export function libraryInstanceFingerprint(page,rootId){
  const nodes=subtree(page,rootId);
  return fingerprint(canonicalJson(nodes.map(node=>node.id===rootId?{...node,parentId:null,component:null}:node)));
}
// V2 stores a bounded correspondence, not previous master content. Historic
// base values are retrieved from the site-authorized immutable checkpoint.
function validSourceMap(map){
  if(!plain(map))return false;
  const entries=Object.entries(map);
  return entries.length>=1&&entries.length<=MAX_NODES&&entries.every(([source,id])=>validId(source)&&validId(id))&&new Set(entries.map(([,id])=>id)).size===entries.length;
}
function validPinRegistry(value){try{return value!==undefined&&Boolean(compileAuthoredBreakpointRegistry(value));}catch{return false;}}
function documentRegistry(document){const page=getPage(document);return Object.hasOwn(page?.settings??{},'authoredBreakpoints')?compileAuthoredBreakpointRegistry(page.settings.authoredBreakpoints):undefined;}
export function isLinkedComponentInstance(node){
  const c=node?.component;
  return node?.type==='custom'&&node.metadata?.contentVersion===1&&node.metadata?.detachedBlockVersion===1&&node.metadata?.blockKind==='selection'&&
    Array.isArray(node.children)&&node.children.length>0&&plain(c)&&
    (c.version===VERSION&&Object.keys(c).length===6||c.version===2&&Object.keys(c).length===7&&validSourceMap(c.sourceMap)||c.version===3&&Object.keys(c).length===8&&validSourceMap(c.sourceMap)&&validPinRegistry(c.registry))&&
    c.kind===INSTANCE_KIND&&typeof c.libraryId==='string'&&UUID.test(c.libraryId)&&Number.isSafeInteger(c.revision)&&c.revision>=1&&
    typeof c.siteId==='string'&&c.siteId.trim().length>0&&c.siteId.length<=160&&typeof c.baseline==='string'&&/^fp1:\d+:[0-9a-f]{16}$/.test(c.baseline);
}
export function makeLinkedComponentReference(page,rootId,entry,siteId){
  // The instantiated snapshot is cloned in exact child order. Persist source
  // ids once at insertion/replacement; never infer correspondence from a
  // dirty tree or two merely similar independently captured masters.
  const source=entry.snapshot.clipboard,wrapper=getNode(page,rootId);
  const pairs=[];
  function pair(sourceId,localId){
    const from=source.nodes[sourceId],to=getNode(page,localId);
    if(!from||!to||from.type!==to.type||from.children.length!==to.children.length)fail('A komponenspéldány forrásazonosítói nem ellenőrizhetők.');
    pairs.push([sourceId,localId]);
    for(let i=0;i<from.children.length;i++)pair(from.children[i],to.children[i]);
  }
  if(wrapper?.children?.length!==1)fail('A komponenspéldány forrásazonosítói nem ellenőrizhetők.');
  pair(source.rootIds[0],wrapper.children[0]);
  const sourceMap=Object.fromEntries(pairs);
  if(!validSourceMap(sourceMap)||pairs.length!==Object.keys(source.nodes).length)fail('A komponenspéldány forrásazonosítói nem ellenőrizhetők.');
  const registry=Object.hasOwn(page.settings??{},'authoredBreakpoints')?compileAuthoredBreakpointRegistry(page.settings.authoredBreakpoints):undefined;
  if(registry&&(entry.snapshot.version!==2||!compareAuthoredBreakpointRegistries(entry.snapshot.clipboard.registry,registry.registry).compatibleForTransfer)||!registry&&entry.snapshot.version!==1)fail('A komponens töréspontjai eltérnek.');
  return {version:registry?3:2,kind:INSTANCE_KIND,libraryId:entry.id,revision:entry.revision,siteId,baseline:libraryInstanceFingerprint(page,rootId),sourceMap,...(registry?{registry:structuredClone(registry.registry)}:{})};
}
export function validateLibraryEntry(entry,siteId,registry){
  if(!plain(entry)||typeof entry.id!=='string'||!UUID.test(entry.id)||!Number.isSafeInteger(entry.revision)||entry.revision<1||entry.archivedAt)
    fail('Érvénytelen vagy archivált könyvtári komponens.');
  const snapshot=validateLibrarySnapshot(entry.snapshot,siteId,registry);
  if(entry.name!==undefined&&entry.name!==snapshot.name)fail('A komponens verzióneve eltér a könyvtári adatoktól.');
  return {...entry,snapshot};
}

export function getLibraryInstanceState(document,nodeId){
  const page=getPage(document),node=getNode(page,nodeId);
  if(!isLinkedComponentInstance(node))return {linked:false,libraryId:null,revision:null,baseline:null,locallyModified:false,canRefresh:false,canMerge:false,reason:''};
  const ref=node.component;
  const status={linked:true,libraryId:ref.libraryId,revision:ref.revision,baseline:ref.baseline,locallyModified:true,canRefresh:false,canMerge:false,reason:''};
  if(ref.siteId!==document?.siteId)return {...status,reason:'A példány másik webhely könyvtárára hivatkozik.'};
  const registry=documentRegistry(document);if(registry?(ref.version!==3||!compareAuthoredBreakpointRegistries(ref.registry,registry.registry).compatibleForTransfer):ref.version===3)return {...status,reason:'A kapcsolt példány és az oldal töréspontjai eltérnek; válaszd le a példányt vagy állítsd vissza a kompatibilis regisztert.'};
  let nodes;
  try{
    nodes=subtree(page,nodeId);
    status.locallyModified=libraryInstanceFingerprint(page,nodeId)!==ref.baseline;
  }catch{return {...status,reason:'A példány szerkezete nem ellenőrizhető.'}}
  // These are independent safety gates, not just fingerprint assumptions:
  // even a structurally valid legacy/imported baseline cannot permit replacing
  // locked descendants or a wrapper that other pages may address by anchor.
  if(nodes.some(item=>item.locked))return {...status,reason:'A példány vagy egyik belső eleme zárolt.'};
  if(nodes.slice(1).some(isLinkedComponentInstance))return {...status,reason:'A példány másik kapcsolt példányt tartalmaz.'};
  let ancestor=node,depth=0;
  while(ancestor){
    if(ancestor.locked||++depth>128)return {...status,reason:'A példány vagy egyik befogadó eleme zárolt.'};
    if(ancestor.id!==nodeId&&isLinkedComponentInstance(ancestor))return {...status,reason:'A példány másik kapcsolt példány belsejében található.'};
    ancestor=ancestor.parentId?getNode(page,ancestor.parentId):null;
  }
  const childIds=new Set(nodes.slice(1).map(item=>item.id));
  // Other pages can contain #anchor URLs, so conservatively do not replace
  // a wrapper or descendants with named anchors until a cross-page dependency
  // index exists. Normal freshly linked wrappers have no authored anchor.
  if(nodes.some(item=>item.accessibility?.id||item.accessibility?.anchorId))
    return {...status,reason:'A példány horgonyazonosítót tartalmaz; a frissítés vagy csere megszakíthatna hivatkozásokat.'};
  for(const other of Object.values(page.nodes)){
    if(other.id===nodeId||childIds.has(other.id))continue;
    if(Array.isArray(other.interactions)&&other.interactions.some(action=>childIds.has(action?.targetId)))
      return {...status,reason:'Másik elem oldalinterakciója a példány belsejére mutat.'};
  }
  if(status.locallyModified){
    const mapped=(ref.version===2||ref.version===3)&&validSourceMap(ref.sourceMap)&&Object.values(ref.sourceMap).length===childIds.size&&Object.values(ref.sourceMap).every(id=>childIds.has(id));
    return {...status,canMerge:Boolean(mapped),reason:mapped?'A példány helyileg módosult. A korábbi rögzített verzió ellenőrzésével ütközésmentes frissítés lehetséges.':'A példány helyileg módosult. A frissítés vagy csere nem írhatja felül ezeket a változásokat.'};
  }
  return {...status,canRefresh:true};
}

/** Meaningful pre-confirmation comparison without exposing raw/private draft
 * content. The latest master is compared to the pinned, locally editable copy;
 * the optional explicit historical 3-way merge is handled separately below.
 */
function compareSnapshotTrees(current,next){
  const counts=nodes=>{
    const result=Object.create(null);
    for(const node of nodes)result[node.type]=(result[node.type]??0)+1;
    return result;
  };
  // Compare ordinary content and visual properties independently of the fresh
  // instance node/anchor IDs. This gives a useful summary even when the
  // next revision has exactly the same shape and node-type counts.
  const projection=nodes=>{
    const ids=new Map(nodes.map((node,index)=>[node.id,index]));
    const anchors=new Map(nodes.flatMap((node,index)=>{
      const anchor=node.accessibility?.id||node.accessibility?.anchorId;
      return anchor?[[anchor,index]]:[];
    }));
    const normalize=(value,key='')=>{
      if(typeof value==='string'){
        if(key==='targetId'&&ids.has(value))return '@node:'+ids.get(value);
        if(['href','actionHref'].includes(key)&&value.startsWith('#')&&anchors.has(value.slice(1)))return '@anchor:'+anchors.get(value.slice(1));
        return value;
      }
      if(Array.isArray(value))return value.map(item=>normalize(item,key));
      if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([field,item])=>[field,normalize(item,field)]));
      return value;
    };
    return {
      structure:nodes.map(node=>({type:node.type,children:node.children.map(id=>ids.get(id))})),
      content:nodes.map(node=>({name:node.name,props:normalize(node.props),interactions:normalize(node.interactions),
        accessibility:{...node.accessibility,...(node.accessibility?.id?{id:'@anchor:'+ids.get(node.id)}:{})}})),
      style:nodes.map(node=>({style:node.style,responsive:node.responsive,states:node.states,visibility:node.visibility,motionKeyframes:node.metadata?.motionKeyframes??null,containerResponsive:node.metadata?.containerResponsive??null}))
    };
  };
  const old=projection(current),fresh=projection(next),changed=key=>canonicalJson(old[key])!==canonicalJson(fresh[key]);
  return {structureChanged:changed('structure'),
    contentChanged:changed('content'),styleChanged:changed('style'),
    currentNodeCount:current.length,latestNodeCount:next.length,currentTypes:counts(current),latestTypes:counts(next)};
}

function compareInstanceSnapshot(document,nodeId,status,latest){
  const current=subtree(getPage(document),nodeId).slice(1);
  const snap=latest.snapshot.clipboard,next=subtree({nodes:snap.nodes},snap.rootIds[0]);
  return {...status,latestRevision:latest.revision,...compareSnapshotTrees(current,next)};
}

// A portable manual checkpoint is not a trusted historical server record. Its
// component/site identity and previous revision are checked on both preview and
// restore; the actor must still be authorized to edit the current master.
export const COMPONENT_CHECKPOINT_MAX_BYTES=LIBRARY_SNAPSHOT_MAX_BYTES+1024;
const CHECKPOINT_FORMAT='sanci-editor-component-checkpoint';
const CHECKPOINT_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validateComponentCheckpoint(checkpoint,siteId,allowAuthored=false){
  assertPlainJson(checkpoint,COMPONENT_CHECKPOINT_MAX_BYTES);
  keys(checkpoint,['format','version','siteId','componentId','sourceRevision','snapshot'],'component checkpoint',['format','version','siteId','componentId','sourceRevision','snapshot']);
  if(checkpoint.format!==CHECKPOINT_FORMAT||checkpoint.version!==(checkpoint.snapshot?.version===2&&allowAuthored?2:1)||checkpoint.siteId!==siteId||typeof checkpoint.componentId!=='string'||!CHECKPOINT_ID.test(checkpoint.componentId)||!Number.isSafeInteger(checkpoint.sourceRevision)||checkpoint.sourceRevision<1||checkpoint.sourceRevision>2147483647)fail('A komponens mentési pontja hibás vagy másik webhelyhez tartozik.');
  noTransferSecrets(checkpoint);
  const snapshot=validateStoredLibrarySnapshot(checkpoint.snapshot,siteId,allowAuthored);
  noTransferSecrets(snapshot);
  const output={format:CHECKPOINT_FORMAT,version:snapshot.version===2?2:1,siteId,componentId:checkpoint.componentId,sourceRevision:checkpoint.sourceRevision,snapshot};
  assertPlainJson(output,COMPONENT_CHECKPOINT_MAX_BYTES);
  return output;
}
export function createComponentCheckpoint(entry,siteId,allowAuthored=false){
  return validateComponentCheckpoint({format:CHECKPOINT_FORMAT,version:entry?.snapshot?.version===2?2:1,siteId,componentId:entry?.id,sourceRevision:entry?.revision,snapshot:entry?.snapshot},siteId,allowAuthored);
}
export function compareComponentCheckpoint(current,checkpoint,siteId,allowAuthored=false){
  const stored=validateStoredLibrarySnapshot(current.snapshot,siteId,allowAuthored),target=validateComponentCheckpoint(checkpoint,siteId,allowAuthored);
  if(current.id!==target.componentId||!Number.isSafeInteger(current.revision)||current.revision<=target.sourceRevision)fail('Csak a kiválasztott komponens régebbi mentési pontja állítható vissza.');
  const old=stored.clipboard,fresh=target.snapshot.clipboard;
  return {currentRevision:current.revision,sourceRevision:target.sourceRevision,nameChanged:stored.name!==target.snapshot.name,...(stored.version===2||target.snapshot.version===2?{registryChanged:!compareAuthoredBreakpointRegistries(stored.clipboard.registry,target.snapshot.clipboard.registry).compatibleForTransfer}:{}),...compareSnapshotTrees(subtree({nodes:old.nodes},old.rootIds[0]),subtree({nodes:fresh.nodes},fresh.rootIds[0]))};
}

// The single-instance comparison now carries the same exact-content fence as
// batch refresh. A revision number alone cannot prove the target snapshot,
// nor can a legacy baseline hash prove the current placement of a wrapper.
function singleReplacementContext(document,nodeId,status,latest){
  const page=getPage(document),node=getNode(page,nodeId);
  const parent=getNode(page,node?.parentId),index=parent?.children?.indexOf(nodeId)??-1;
  if(!parent||index<0||parent.children.lastIndexOf(nodeId)!==index)
    return {reason:'A példány befogadó helye nem ellenőrizhető.',expectation:null};
  const lineage=[],seen=new Set();let ancestor=node;
  while(ancestor){
    if(seen.has(ancestor.id)||lineage.length>=MAX_PAGE_HIERARCHY_DEPTH)
      return {reason:'A példány hierarchiája nem ellenőrizhető.',expectation:null};
    seen.add(ancestor.id);lineage.push(ancestor.id);
    ancestor=ancestor.parentId?getNode(page,ancestor.parentId):null;
  }
  if(lineage.at(-1)!==page.rootId)return {reason:'A példány hierarchiája nem ellenőrizhető.',expectation:null};
  const c=latest.snapshot.clipboard,source=subtree(page,nodeId),next=subtree({nodes:c.nodes},c.rootIds[0]);
  let targetDepth=0;
  for(const item of next){let depth=1,p=item.parentId;while(p){depth++;p=c.nodes[p]?.parentId;}targetDepth=Math.max(targetDepth,depth);}
  const projectedCount=Object.keys(page.nodes).length-source.length+1+next.length;
  const reason=projectedCount>MAX_PAGE_NODE_COUNT?'Az új verzió túllépné az oldal elemkorlátját.':
    lineage.length+targetDepth-1>MAX_PAGE_HIERARCHY_DEPTH?'Az új verzió túllépné az oldal megengedett hierarchiamélységét.':'';
  return {reason,expectation:{siteId:document.siteId,pageId:page.id,pageRevision:page.revision??0,documentRevision:document.revision??0,
    nodeId,libraryId:status.libraryId,revision:status.revision,baseline:status.baseline,parentId:parent.id,index,lineage,
    sourceTree:canonicalJson(source),targetLibraryId:latest.id,targetRevision:latest.revision,targetSnapshot:canonicalJson(latest.snapshot)}};
}
// Rebuild the original insertion using the recorded IDs. Anchors are a
// separate global-reference lifecycle and deliberately not in this slice.
function projectMappedPin(entry,ref,rootId,parentId){
  const c=entry.snapshot.clipboard,map=ref.sourceMap,ids=Object.keys(c.nodes);
  if(ids.length!==Object.keys(map).length||ids.some(id=>!Object.hasOwn(map,id))||Object.values(map).includes(rootId))fail('A mester szerkezete vagy forrásazonosítói változtak; helyi módosítások nem egyesíthetők.');
  const wrapper=createNode('custom',{id:rootId,parentId,name:entry.snapshot.name.slice(0,146)+' – saját blokk',style:{display:'block',minWidth:'0'},metadata:{contentVersion:1,detachedBlockVersion:1,blockKind:'selection'},children:[map[c.rootIds[0]]]});
  const nodes=Object.fromEntries([[rootId,wrapper],...ids.map(id=>{
    const from=c.nodes[id],copy=structuredClone(from);
    if(from.accessibility?.id||from.accessibility?.anchorId)fail('A mester horgonyazonosítót tartalmaz; mezőfrissítés nem biztonságos.');
    copy.id=map[id];copy.parentId=id===c.rootIds[0]?rootId:map[from.parentId];
    copy.children=from.children.map(child=>map[child]);
    copy.interactions=copy.interactions.map(action=>({...action,targetId:map[action.targetId]}));
    return [copy.id,copy];
  })]);
  return {nodes,rootId};
}
// The preview and confirmation must agree on every new local ID. Allocate
// deterministically from the exact selected page/instance/source/version, with
// a collision probe against *all* current page nodes (including removed ones).
// The fingerprint is merely an ID seed, never an identity/authentication test.
function allocateTargetMap(page,rootId,latest,ref){
  const sourceIds=Object.keys(latest.snapshot.clipboard.nodes).sort(),previous=ref.sourceMap;
  if(!sourceIds.some(id=>Object.hasOwn(previous,id)))fail('A mester összes forrásazonosítója megváltozott; helyi módosítások nem egyesíthetők.');
  const occupied=new Set(Object.keys(page.nodes)),pairs=[];
  for(const id of sourceIds){
    if(Object.hasOwn(previous,id)){pairs.push([id,previous[id]]);continue;}
    const seed='cmp_'+fingerprint(canonicalJson([page.id,rootId,ref.libraryId,latest.revision,id])).split(':').at(-1);
    let candidate=seed,probe=0;
    while(occupied.has(candidate)&&probe<=MAX_PAGE_NODE_COUNT+MAX_NODES)candidate=seed+'_'+(++probe);
    if(occupied.has(candidate)||!validId(candidate))fail('Az új komponenselem azonosítója nem foglalható le.');
    occupied.add(candidate);pairs.push([id,candidate]);
  }
  return Object.fromEntries(pairs);
}
const sameValue=(a,b)=>canonicalJson(a)===canonicalJson(b);
const mapFields=(object,label)=>{
  if(!plain(object)||Object.keys(object).some(key=>forbidden.has(key)))fail('Érvénytelen mezők a példányban: '+label);
  return object;
};
const fieldNames=new Set(['name','props','style','responsive','states','visibility','accessibility','metadata']);
// Never infer a decision from a display label. IDs encode the exact local
// node and field segments without ambiguity (including dotted property keys).
// Only an explicit complete set of decisions for at most 20 atomic fields can
// authorize a merge; structural conflicts stay non-resolvable in this flow.
export const COMPONENT_FIELD_CONFLICT_LIMIT=20;
const CONFLICT_ID_LIMIT=1024;
const conflictResolutionError='A mezőütközésekhez pontosan az összehasonlított mezőkre vonatkozó, teljes választás szükséges.';
function readConflictResolutions(resolutions){
  if(resolutions===undefined)return null;
  if(!Array.isArray(resolutions)||resolutions.length<1||resolutions.length>COMPONENT_FIELD_CONFLICT_LIMIT)
    fail(conflictResolutionError);
  const choices=new Map();
  for(const item of resolutions){
    if(!plain(item)||Object.getOwnPropertySymbols(item).length)fail(conflictResolutionError);
    const descriptors=Object.getOwnPropertyDescriptors(item);
    if(Object.keys(descriptors).length!==2||['id','choice'].some(key=>!descriptors[key]?.enumerable||!Object.hasOwn(descriptors[key],'value')))fail(conflictResolutionError);
    const id=descriptors.id.value,choice=descriptors.choice.value;
    if(typeof id!=='string'||!id||id.length>CONFLICT_ID_LIMIT||!['local','master'].includes(choice)||choices.has(id))fail(conflictResolutionError);
    choices.set(id,choice);
  }
  return choices;
}
function conflictValuePreview(value){
  if(value===undefined)return 'Nincs megadva';
  // This is an inert, bounded presentation of the current same-site editor
  // content, never a stored resolution, URL, HTML fragment or server payload.
  const text=canonicalJson(value);
  return text.length<=180?text:text.slice(0,177).replace(/[\uD800-\uDBFF]$/,'')+'…';
}
/**
 * Deterministic three-way merge. No stored raw base content and no guessed
 * positional identity. Objects like Rich Text trees are atomic at their
 * property boundary. The local hierarchy must still equal the recorded base;
 * the master may add/remove/move/reorder nodes with stable retained source IDs.
 * Deleting an overridden node or changing a retained node's type is a conflict.
 * All existing local hierarchy/lock/anchor/action admission remains in force.
 */
export function planLibraryInstanceMerge(document,nodeId,entry,baseEntry,resolutions){
  const choices=readConflictResolutions(resolutions);
  const page=getPage(document),node=getNode(page,nodeId),status=getLibraryInstanceState(document,nodeId);
  if(!status.canMerge)fail(status.reason||'A példány nem alkalmas mezőfrissítésre.');
  const registry=documentRegistry(document),scopes=registry?.ids??devices,ref=node.component,latest=validateLibraryEntry(entry,document?.siteId,registry),base=validateLibraryEntry(baseEntry,document?.siteId,registry);
  if(base.id!==ref.libraryId||base.revision!==ref.revision||latest.id!==ref.libraryId||latest.revision<=ref.revision)fail('A korábbi rögzített verzió vagy a mester azonosítója eltér.');
  const before=projectMappedPin(base,ref,nodeId,node.parentId);
  if(libraryInstanceFingerprint(before,nodeId)!==ref.baseline)fail('A rögzített alapverzió nem egyezik a szerződéses példánnyal.');
  const sourceMap=allocateTargetMap(page,nodeId,latest,ref),target=projectMappedPin(latest,{...ref,sourceMap},nodeId,node.parentId);
  const removedNodeIds=Object.keys(before.nodes).filter(id=>!Object.hasOwn(target.nodes,id));
  const addedNodeIds=Object.keys(target.nodes).filter(id=>!Object.hasOwn(before.nodes,id));
  const structuralSummary={added:addedNodeIds.length,removed:removedNodeIds.length,reparented:0,reorderedParents:0};
  const merged={},conflicts=[],conflictOptions=[],summary={preserved:0,masterApplied:0,agreed:0};
  const resolutionSummary={local:0,master:0},usedChoices=new Set(),conflictingFieldSources=new Map();
  let structuralConflicts=0,fieldConflicts=0,oversizedConflictId=false;
  const mergeValue=(old,local,next,nodeId,segments,path)=>{
    const l=!sameValue(old,local),r=!sameValue(old,next);
    if(l&&r&&!sameValue(local,next)){
      fieldConflicts++;
      const id=JSON.stringify([nodeId,...segments]),choice=choices?.get(id);
      conflictingFieldSources.set(id,choice||'local');
      if(id.length>CONFLICT_ID_LIMIT)oversizedConflictId=true;
      if(conflictOptions.length<COMPONENT_FIELD_CONFLICT_LIMIT)
        conflictOptions.push({id,label:path,base:conflictValuePreview(old),local:conflictValuePreview(local),master:conflictValuePreview(next)});
      if(choice){
        usedChoices.add(id);resolutionSummary[choice]++;
        if(choice==='local'){summary.preserved++;return local;}
        summary.masterApplied++;return next;
      }
      conflicts.push(path);return local;
    }
    if(l&&r){summary.agreed++;return local;}
    if(l){summary.preserved++;return local;}
    if(r)summary.masterApplied++;
    return next;
  };
  const mergeMap=(old,local,next,nodeId,segments,path)=>{
    old=mapFields(old,path);local=mapFields(local,path);next=mapFields(next,path);
    const keys=new Set([...Object.keys(old),...Object.keys(local),...Object.keys(next)]),result={};
    for(const key of keys){
      const value=mergeValue(old[key],local[key],next[key],nodeId,[...segments,key],path+'.'+key);
      if(value!==undefined)result[key]=structuredClone(value);
    }
    return result;
  };
  const fixed=node=>Object.fromEntries(Object.entries(node).filter(([key])=>!fieldNames.has(key)));
  for(const [id,old] of Object.entries(before.nodes)){
    const live=getNode(page,id),next=target.nodes[id];
    const local=live&&id===nodeId?{...live,component:null}:live;
    // Independent field overrides only: even a local reorder/reparent with
    // exact map coverage cannot silently lose its local hierarchy intent.
    if(!local||!sameValue(fixed(old),fixed(local)))
      fail('A példány helyi szerkezete vagy kapcsolatai változtak; a frissítés leállt.');
    const path=old.name+' ('+id+')';
    if(!next){
      if(!sameValue(old,local)){conflicts.push(path+'.szerkezet.törölt');structuralConflicts++;}
      continue;
    }
    if(old.type!==next.type){conflicts.push(path+'.szerkezet.típus');structuralConflicts++;continue;}
    if(old.parentId!==next.parentId)structuralSummary.reparented++;
    // Count only relative order changes among children retained by this same
    // parent. Additions/removals and reparenting are reported separately.
    const oldOrder=old.children.filter(child=>target.nodes[child]?.parentId===id);
    const nextOrder=next.children.filter(child=>before.nodes[child]?.parentId===id);
    if(!sameValue(oldOrder,nextOrder))structuralSummary.reorderedParents++;
    const output=structuredClone(next);
    output.name=mergeValue(old.name,local.name,next.name,id,['name'],path+'.name');
    for(const key of ['props','style','states','visibility','accessibility'])
      output[key]=mergeMap(old[key],local[key],next[key],id,[key],path+'.'+key);
    output.responsive=Object.fromEntries(scopes.filter(d=>Object.hasOwn(old.responsive,d)||Object.hasOwn(local.responsive,d)||Object.hasOwn(next.responsive,d)).map(d=>[d,mergeMap(old.responsive[d]??{},local.responsive[d]??{},next.responsive[d]??{},id,['responsive',d],path+'.responsive.'+d)]));
    // Style marker is a per-field companion to Inspector values. Keep both
    // disjoint memberships, not a whole-map overwrite when devices differ.
    const markers=item=>new Set(item.metadata?.inspectorStyleContract?.fields??[]);
    const sansMarkers=item=>Object.fromEntries(Object.entries(item.metadata??{}).filter(([key])=>key!=='inspectorStyleContract'));
    output.metadata=mergeMap(sansMarkers(old),sansMarkers(local),sansMarkers(next),id,['metadata'],path+'.metadata');
    const [b,l,r]=[old,local,next].map(markers),fields=[];
    for(const marker of new Set([...b,...l,...r])){
      const [scope,key]=marker.split(':');
      const fieldId=JSON.stringify(scope==='style'?[id,'style',key]:[id,'responsive',scope,key]);
      const choice=conflictingFieldSources.get(fieldId);
      // A chosen conflicting style value carries its own strict validation
      // membership. Otherwise retain the existing independent marker merge.
      const bool=choice==='local'?l.has(marker):choice==='master'?r.has(marker):l.has(marker)!==b.has(marker)?l.has(marker):r.has(marker);
      const value=scope==='style'?output.style[key]:output.responsive[scope]?.[key];
      if(bool&&value!==undefined&&value!==null&&value!=='')fields.push(marker);
    }
    if(fields.length)output.metadata.inspectorStyleContract={version:1,fields:fields.sort()};
    if(!validateInspectorStyleContract(output,registry))fail('Az egyesített Inspector-érték nem érvényes.');
    merged[id]=output;
  }
  const canResolve=fieldConflicts>0&&fieldConflicts<=COMPONENT_FIELD_CONFLICT_LIMIT&&!structuralConflicts&&!oversizedConflictId;
  if(choices&&(!canResolve||conflicts.length||usedChoices.size!==choices.size||usedChoices.size!==fieldConflicts))
    fail(conflictResolutionError);
  if(conflicts.length)return {conflicts:conflicts.slice(0,COMPONENT_FIELD_CONFLICT_LIMIT),conflictCount:conflicts.length,summary,structuralSummary,
    ...(canResolve?{conflictOptions}: {})};
  for(const id of addedNodeIds)merged[id]=structuredClone(target.nodes[id]);
  const reference={...ref,sourceMap,revision:latest.revision,baseline:libraryInstanceFingerprint(target,nodeId)};
  merged[nodeId].component=reference;
  // Prove all merged values as one Page Model before exposing an actionable
  // comparison, and again at the actual command boundary.
  const projected=structuredClone(document),projectedPage=getPage(projected);
  for(const id of removedNodeIds)delete projectedPage.nodes[id];
  Object.assign(projectedPage.nodes,merged);assertValidEditorDocument(projected,{registry});
  // Canonical key order avoids accidental UI selection-order changes while
  // the exact base/local/master bytes remain fenced by the command.
  const resolutionChoices=choices?[...choices].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([id,choice])=>({id,choice})):undefined;
  return {nodes:merged,removedNodeIds,reference,summary,structuralSummary,conflicts:[],conflictCount:0,
    ...(resolutionChoices?{resolutionChoices,resolutionSummary}: {})};
}
export function compareLibraryInstance(document,nodeId,entry,baseEntry,resolutions){
  const status=getLibraryInstanceState(document,nodeId);
  if(!status.linked)fail('A kijelölt elem nem kapcsolt példány.');
  const latest=validateLibraryEntry(entry,document?.siteId,documentRegistry(document));
  if(latest.id!==status.libraryId)fail('Nem a példányhoz tartozó könyvtári komponens.');
  const updateAvailable=latest.revision>status.revision;
  const fence=singleReplacementContext(document,nodeId,status,latest);
  const result={...compareInstanceSnapshot(document,nodeId,status,latest),updateAvailable,
    canRefresh:status.canRefresh&&updateAvailable&&!fence.reason,
    expectation:fence.expectation,
    reason:status.reason||(!updateAvailable?'Nincs újabb könyvtári verzió.':fence.reason)};
  if(!status.canMerge||!updateAvailable||fence.reason||!baseEntry)
    return resolutions===undefined?result:{...result,canRefresh:false,reason:conflictResolutionError};
  try{
    const base=validateLibraryEntry(baseEntry,document.siteId,documentRegistry(document)),baseSnapshot=canonicalJson(base.snapshot);
    const plan=planLibraryInstanceMerge(document,nodeId,latest,base,resolutions);
    if(plan.conflictCount)return {...result,reason:'A helyi módosítás és a mester változtatása ütközik. A példány változatlan.',conflicts:plan.conflicts,conflictCount:plan.conflictCount,mergeSummary:plan.summary,structuralSummary:plan.structuralSummary,
      ...(plan.conflictOptions?{conflictOptions:plan.conflictOptions,expectation:{...fence.expectation,baseRevision:base.revision,baseSnapshot}}: {})};
    return {...result,canRefresh:true,reason:plan.resolutionChoices?'Minden mezőütközéshez kifejezett választás tartozik; külön megerősítés szükséges.':'Ütközésmentes háromutas frissítés; a helyi változtatások megmaradnak.',mergeSummary:plan.summary,structuralSummary:plan.structuralSummary,
      ...(plan.resolutionSummary?{resolutionSummary:plan.resolutionSummary}: {}),
      expectation:{...fence.expectation,baseRevision:base.revision,baseSnapshot,mergedSourceMap:plan.reference.sourceMap,
        ...(plan.resolutionChoices?{conflictResolutions:plan.resolutionChoices}: {})}};
  }catch(error){return {...result,reason:String(error.message||error)};}

}
export function assertLibraryInstanceReplacementExpectation(comparison,expected){
  if(!plain(expected)||!comparison?.expectation||canonicalJson(expected)!==canonicalJson(comparison.expectation))
    fail('A példány, kijelölés vagy a könyvtári verzió időközben változott. Hasonlítsd össze újra.');
}

// A batch deliberately keeps the existing clean-instance policy. Historical
// field reconciliation is a separate single-instance confirmation workflow;
// neither legacy dirty pins nor a group of new dirty pins can be guessed.
// Compare at most 20 whole wrappers, preserving their IDs and placements.
export const COMPONENT_BATCH_REFRESH_LIMIT=20;
export function compareLibraryInstanceBatch(document,nodeIds,entry){
  const page=getPage(document),latest=validateLibraryEntry(entry,document?.siteId,documentRegistry(document));
  if(!page||!Array.isArray(nodeIds)||nodeIds.length<2||nodeIds.length>COMPONENT_BATCH_REFRESH_LIMIT||nodeIds.some(id=>typeof id!=='string'||!ID.test(id))||new Set(nodeIds).size!==nodeIds.length)fail('Jelölj ki 2–20 különböző kapcsolt példányt.');
  const snap=latest.snapshot.clipboard,latestNodes=subtree({nodes:snap.nodes},snap.rootIds[0]);
  let latestDepth=0;
  for(const node of latestNodes){let depth=1,parent=node.parentId;while(parent){depth++;parent=snap.nodes[parent]?.parentId;}latestDepth=Math.max(latestDepth,depth);}
  const items=[],sources=[];let projectedNodeCount=Object.keys(page.nodes).length;
  for(const nodeId of nodeIds){
    const node=getNode(page,nodeId),status=getLibraryInstanceState(document,nodeId);
    const item={nodeId,name:node?.name||'Kapcsolt példány',revision:status.revision,latestRevision:latest.revision,canRefresh:false,reason:''};
    if(!status.linked){items.push({...item,reason:'A kijelölt elem nem kapcsolt példány.'});continue;}
    if(status.libraryId!==latest.id){items.push({...item,reason:'A példány egy másik könyvtári komponenshez tartozik.'});continue;}
    let diff;
    try{diff=compareInstanceSnapshot(document,nodeId,status,latest);}catch{items.push({...item,reason:'A példány szerkezete nem ellenőrizhető.'});continue;}
    Object.assign(item,{structureChanged:diff.structureChanged,contentChanged:diff.contentChanged,styleChanged:diff.styleChanged,currentNodeCount:diff.currentNodeCount,latestNodeCount:diff.latestNodeCount});
    if(!status.canRefresh){items.push({...item,reason:status.reason});continue;}
    if(latest.revision<=status.revision){items.push({...item,reason:'A példányhoz nincs újabb megnyitott verzió.'});continue;}
    const parent=getNode(page,node.parentId),index=parent?.children?.indexOf(nodeId)??-1;
    if(!parent||index<0||parent.children.lastIndexOf(nodeId)!==index){items.push({...item,reason:'A példány befogadó helye nem ellenőrizhető.'});continue;}
    let ancestor=node,depth=0;const lineage=[];
    while(ancestor){lineage.push(ancestor.id);depth++;ancestor=ancestor.parentId?getNode(page,ancestor.parentId):null;}
    if(lineage.at(-1)!==page.rootId||depth+latestDepth-1>MAX_PAGE_HIERARCHY_DEPTH){items.push({...item,reason:'Az új verzió túllépné az oldal megengedett hierarchiamélységét.'});continue;}
    projectedNodeCount+=diff.latestNodeCount-diff.currentNodeCount;
    // Bind exact canonical target bytes and source subtree bytes, not just
    // version numbers or a short non-cryptographic baseline fingerprint.
    sources.push({nodeId,libraryId:status.libraryId,revision:status.revision,baseline:status.baseline,parentId:parent.id,index,lineage,sourceTree:canonicalJson(subtree(page,nodeId))});
    items.push({...item,canRefresh:true});
  }
  const canRefresh=items.every(item=>item.canRefresh)&&projectedNodeCount<=MAX_PAGE_NODE_COUNT;
  const reason=items.some(item=>!item.canRefresh)?'Legalább egy kijelölt példány nem frissíthető biztonságosan; egyik sem változik.':projectedNodeCount>MAX_PAGE_NODE_COUNT?'Az együttes frissítés túllépné az oldal elemkorlátját.':'';
  const expectation=canRefresh?{siteId:document.siteId,pageId:page.id,pageRevision:page.revision??0,documentRevision:document.revision??0,targetLibraryId:latest.id,targetRevision:latest.revision,targetSnapshot:canonicalJson(latest.snapshot),sources}:null;
  return {canRefresh,reason,items,expectation,projectedNodeCount};
}
export function assertLibraryInstanceBatchExpectation(document,nodeIds,entry,expected){
  const result=compareLibraryInstanceBatch(document,nodeIds,entry);
  if(!result.canRefresh)fail(result.reason||'A kijelölt példányok nem frissíthetők.');
  if(!plain(expected)||canonicalJson(expected)!==canonicalJson(result.expectation))fail('A kijelölés, példányok vagy a könyvtári verzió időközben változott. Hasonlítsd össze újra.');
  return result;
}

/** Compare a different active stored definition, not a newer version of the
 * current component. Revisions of independent definitions are incomparable as
 * a sequence. The expectation binds confirmation to the exact source pin,
 * selection, site and target pin. The mutation must recheck the live model.
 * The common replacement path follows GrapesJS Component.replaceWith's stable
 * collection position concept, additionally retaining our addressable wrapper.
 */
export function compareLibraryInstanceAlternative(document,nodeId,entry){
  const status=getLibraryInstanceState(document,nodeId);
  if(!status.linked)fail('A kijelölt elem nem kapcsolt példány.');
  const latest=validateLibraryEntry(entry,document?.siteId,documentRegistry(document));
  if(latest.id===status.libraryId)fail('Válassz a forrástól eltérő aktív könyvtári komponenst.');
  const fence=singleReplacementContext(document,nodeId,status,latest);
  return {...compareInstanceSnapshot(document,nodeId,status,latest),targetLibraryId:latest.id,canSwitch:status.canRefresh&&!fence.reason,
    reason:status.reason||fence.reason,expectation:fence.expectation};
}

/** Only explicit same-type text slots can carry local overrides across
 * independent variants. The full actual tree must equal its exact pinned
 * source after resetting only those fields; no matching by order/name. */
export function planLibraryFamilyTextOverrideSwitch(document,nodeId,entry,baseEntry,pairs){
 const page=getPage(document),node=getNode(page,nodeId),status=getLibraryInstanceState(document,nodeId);
 if(!status.linked||!status.locallyModified||!status.canMerge)fail(status.reason||'Csak ellenőrzött, szöveghelyen módosított kapcsolt példány váltható.');
 const registry=documentRegistry(document),ref=node.component,latest=validateLibraryEntry(entry,document.siteId,registry),base=validateLibraryEntry(baseEntry,document.siteId,registry);
 if(base.id!==ref.libraryId||base.revision!==ref.revision||latest.id===base.id)fail('A forrás pinned verzió vagy a választott másik mester nem egyezik.');
 if(Object.values(latest.snapshot.clipboard.nodes).some(n=>n.locked||n.accessibility?.id||n.accessibility?.anchorId||isLinkedComponentInstance(n)))fail('A célmester zárolt, horgonyhoz kötött vagy kapcsolt belső eleme nem kompatibilis a szövegmegőrzéssel.');
 assertPlainJson(pairs,FAMILY_SLOT_LIMITS.bytes);
 if(!Array.isArray(pairs)||pairs.length<1||pairs.length>FAMILY_SLOT_LIMITS.slots)fail('Nincs kompatibilis, pontos szöveghely-hozzárendelés.');
 const before=projectMappedPin(base,ref,nodeId,node.parentId);
 if(libraryInstanceFingerprint(before,nodeId)!==ref.baseline)fail('A rögzített alapverzió nem egyezik a szerződéses példánnyal.');
 const fence=singleReplacementContext(document,nodeId,status,latest);
 if(fence.reason||!fence.expectation)fail(fence.reason||'A példány helye nem ellenőrizhető.');
 const actual=subtree(page,nodeId),expected=subtree(before,nodeId);
 if(actual.length!==expected.length)fail('A példány szerkezete változott; a szöveghely-csere tiltott.');
 const locally=Object.fromEntries(actual.map(n=>[n.id,structuredClone(n)]));
 const slots=new Set(),sourceFields=new Set(),targetFields=new Set(),overrides=[],styleMarkers=new Map();
 const field=(binding,master,kind)=>{
  keys(binding,['componentId','masterRevision','nodeId','nodeType','field'],'slot binding',['componentId','masterRevision','nodeId','nodeType','field']);
  if(binding.componentId!==master.id||binding.masterRevision!==master.revision||!validId(binding.nodeId)||!isKnownComponentFamilySlotField(binding.field)||componentFamilySlotField(kind,binding.nodeType)!==binding.field)fail('A szöveghely mestere, verziója vagy mezőtípusa nem egyezik.');
  const n=master.snapshot.clipboard.nodes[binding.nodeId];
  if(!n||n.type!==binding.nodeType||!isComponentFamilySlotNode(kind,n))fail('A szöveghely nem kompatibilis authored szövegmező.');
  return n;
 };
 for(const pair of pairs){
  keys(pair,['slotId','name','kind','source','target'],'family slot pair',['slotId','name','kind','source','target']);
  if(!UUID.test(String(pair.slotId||''))||slots.has(pair.slotId)||!validName(pair.name)||!FAMILY_SLOT_KINDS.includes(pair.kind))fail('A szöveghely-hozzárendelés azonosítója érvénytelen.');
  slots.add(pair.slotId);
  const a=field(pair.source,base,pair.kind),b=field(pair.target,latest,pair.kind),property=pair.source.field;
  const sourceKey=JSON.stringify([a.id,property]),targetKey=JSON.stringify([b.id,property]);
  if(a.type!==b.type||pair.target.field!==property||sourceFields.has(sourceKey)||targetFields.has(targetKey))fail('A mezőhely nem egyedi vagy eltérő típusú.');
  sourceFields.add(sourceKey);targetFields.add(targetKey);
  const localId=ref.sourceMap[a.id],old=before.nodes[localId],current=locally[localId];
  if(!old||!current||current.type!==a.type||!isComponentFamilySlotNode(pair.kind,current))fail('A példány helyi mezője nem ellenőrizhető.');
  const styleDescriptor=componentFamilyStyleDescriptor(pair.kind);
  if(styleDescriptor){
   const {scope,key,propertyId}=styleDescriptor;
   if(!isComponentFamilySlotNode(pair.kind,old))fail('A forrás színhelye nem ellenőrizhető.');
   const value=current.responsive[scope][key],definition=listProperties({nodeType:b.type}).find(f=>f.id===propertyId&&f.responsive===true&&f.key===key);
   if(!definition||normalizeInspectorValue(definition,value)!==value)fail('A helyi töréspont tipográfiai értéke nem kompatibilis.');
   if(value!==old.responsive[scope][key]){
    // Accumulate the exact expected marker deltas for this node. Different
    // declared viewport color slots can coexist; other metadata is still exact.
    const expectedNode=styleMarkers.get(localId)||structuredClone(old);
    trackInspectorStylePatch(expectedNode,scope,{[key]:value},registry);
    styleMarkers.set(localId,expectedNode);
    overrides.push({slotId:pair.slotId,name:pair.name,sourceNodeId:a.id,targetNodeId:b.id,targetNodeType:b.type,value,mirrorContent:false,field:property,kind:pair.kind});
    current.responsive[scope][key]=old.responsive[scope][key];
   }
   continue;
  }
  const value=current.props[property],definition=CONTENT_FIELDS[b.type]?.find(f=>f.key===property);
  if(!definition||normalizeContentField(definition,value)!==value)fail('A helyi érték nem kompatibilis a célmezővel.');
  if(value!==old.props[property]){
    // Only the real plain-text command's exact legacy content mirror is covered;
    // a href slot does not transfer target, url, newWindow, or other props.
    const mirrorContent=pair.kind==='plain-text'&&(!sameValue(current.props.content,old.props.content)||Object.hasOwn(current.props,'content')!==Object.hasOwn(old.props,'content'));
    if(mirrorContent&&current.props.content!==value)fail('A helyi szöveg tükörmezője önállóan változott; a csere nem biztonságos.');
    overrides.push({slotId:pair.slotId,name:pair.name,sourceNodeId:a.id,targetNodeId:b.id,targetNodeType:b.type,value,mirrorContent,...(property==='href'?{field:'href',kind:'link-url'}:{})});
    current.props[property]=old.props[property];
    if(mirrorContent){if(Object.hasOwn(old.props,'content'))current.props.content=structuredClone(old.props.content);else delete current.props.content;}
  }
 }
 for(const [localId,expectedNode] of styleMarkers){
  if(canonicalJson(locally[localId].metadata)!==canonicalJson(expectedNode.metadata))fail('A helyi szín Inspector-jelölése vagy más metaadata nem egyezik.');
  locally[localId].metadata=structuredClone(before.nodes[localId].metadata);
 }
 if(!overrides.length)fail('Nincs megőrizhető, hozzárendelt helyi szövegmódosítás.');
 // Compare every node, every property and hierarchy exactly. The wrapper's
 // link metadata is the one intentional exception (same baseline detector).
 const canonicalTree=nodes=>canonicalJson(nodes.map(n=>n.id===nodeId?{...n,parentId:null,component:null}:n));
 if(canonicalTree(subtree({nodes:locally},nodeId))!==canonicalTree(expected))fail('Más, nem kijelölt szöveghely vagy szerkezeti/stílusmódosítás is van; a csere nem írhatja felül.');
 const expectation={...fence.expectation,baseRevision:base.revision,baseSnapshot:canonicalJson(base.snapshot),familySlotPairs:canonicalJson(pairs),familyTextOverrides:canonicalJson(overrides)};
 return {overrides,expectation,target:latest};
}
export function compareLibraryFamilyTextOverrideSwitch(document,nodeId,entry,baseEntry,pairs){
 const status=getLibraryInstanceState(document,nodeId);
 const plan=planLibraryFamilyTextOverrideSwitch(document,nodeId,entry,baseEntry,pairs);
 return {...compareInstanceSnapshot(document,nodeId,status,plan.target),targetLibraryId:plan.target.id,canSwitch:true,reason:'Csak a felsorolt saját mezőmódosítások maradnak meg.',preservedTextSlots:plan.overrides,expectation:plan.expectation};
}

/** Validate metadata-only automatic history responses before rendering them. */
export const COMPONENT_HISTORY_VERSION_LIMIT=100;
export function validateComponentHistoryList(value,{siteId,componentId,currentRevision}={}){
  assertPlainJson(value,160_000);
  keys(value,['id','siteId','currentRevision','items','historyStart','remainingVersions'],'component history',['id','siteId','currentRevision','items','historyStart','remainingVersions']);
  if(value.id!==componentId||value.siteId!==siteId||value.currentRevision!==currentRevision||typeof componentId!=='string'||!CHECKPOINT_ID.test(componentId)||typeof siteId!=='string'||!siteId||!Number.isSafeInteger(currentRevision)||currentRevision<1||!Array.isArray(value.items)||value.items.length>COMPONENT_HISTORY_VERSION_LIMIT)fail('Érvénytelen vagy elavult komponens verzióelőzmény.');
  const validDate=date=>typeof date==='string'&&Number.isFinite(Date.parse(date));
  for(const [index,item] of value.items.entries()){
    keys(item,['revision','name','updatedAt','archivedAt','captureKind','recordedAt'],'history item',['revision','name','updatedAt','archivedAt','captureKind','recordedAt']);
    if(item.revision!==currentRevision-index||!validName(item.name)||!validDate(item.updatedAt)||!validDate(item.recordedAt)||!(item.archivedAt===null||validDate(item.archivedAt))||!['baseline','create','change','archive','restore'].includes(item.captureKind))fail('Érvénytelen komponens verzióelőzmény.');
    if(index===value.items.length-1){if(!['baseline','create'].includes(item.captureKind)||item.captureKind==='create'&&item.revision!==1)fail('Érvénytelen verzióelőzmény-kezdőpont.');}
    else if(['baseline','create'].includes(item.captureKind))fail('A komponens verzióelőzménye nem folytonos.');
  }
  if(value.historyStart!==(value.items.at(-1)?.revision??null)||value.remainingVersions!==Math.max(0,COMPONENT_HISTORY_VERSION_LIMIT-value.items.length-(value.items.length?0:1)))fail('Érvénytelen verzióelőzmény-korlát.');
  return structuredClone(value);
}
