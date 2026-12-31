import {isLinkedComponentInstance} from './component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v27';
import {isDetachedReusableBlock} from './design-system/block-catalog.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {AUTHORED_ONLY_CONTENT_TYPES,CONTENT_TYPES,STRUCTURAL_TYPES,isAuthoredContent} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import { NODE_TYPES } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { listProperties } from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {getInspectorValueContract} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';

// A palette entry is only complete when Inspector, canvas and public behavior
// are all verified. The current Editor has no such blanket acceptance yet.
const partial=new Set([...CONTENT_TYPES,...STRUCTURAL_TYPES,'root','richtext','schedule','code','countdown','social','embed','divider','spacer']);
const published=partial;

export const ELEMENT_CAPABILITIES = Object.freeze(Object.fromEntries(
  Object.values(NODE_TYPES).map(type => [type, Object.freeze({
    status: partial.has(type) ? 'PARTIAL' : 'PLANNED',
    canvas: partial.has(type),
    inspector: partial.has(type) ? 'PARTIAL' : 'PLANNED',
    public: published.has(type) ? 'PARTIAL' : 'PLANNED'
  })])
));

const unavailable=Object.freeze({status:'UNAVAILABLE',canvas:false,inspector:'UNAVAILABLE',public:'UNAVAILABLE'});

function inspectorInitialValueSource(property){
  if(property.responsive)return Object.freeze({
    strategy:'resolved-style',
    key:property.key,
    precedence:Object.freeze(['responsive-cascade','node.style','authored-content-default']),
    fallback:['layout','flex','grid'].includes(property.group)?'computed-canvas-style':'css-initial-or-inherited'
  });
  if(property.id==='content.text')return Object.freeze({strategy:'node-props',keys:Object.freeze(['text','content']),fallback:'node.name'});
  if(property.id==='content.href')return Object.freeze({strategy:'node-props',keys:Object.freeze(['href']),fallback:'empty'});
  return Object.freeze({strategy:'node-field',key:property.key??'name',fallback:'node.type'});
}

// Newly implemented types cannot reuse their old placeholder representation.
export function hasPublicNodeCapability(node){
  return getElementCapability(node?.type).public==='PARTIAL'&&
    (!['component','custom'].includes(node.type)||isDetachedReusableBlock(node)||isLinkedComponentInstance(node))&&
    (!AUTHORED_ONLY_CONTENT_TYPES.includes(node.type)||(isAuthoredContent(node)&&Array.isArray(node.children)&&node.children.length===0));
}
export function getElementCapability(type) {
  return typeof type==='string'&&Object.hasOwn(ELEMENT_CAPABILITIES,type)?ELEMENT_CAPABILITIES[type]:unavailable;
}

/** Registry declarations, not a claim that every lifecycle acceptance passed.
 * Query at use time so registered extensions and appliesTo stay authoritative.
 * Planned and unknown types deliberately expose no working Inspector controls.
 */
export function getElementInspectorContract(type) {
  const capability=getElementCapability(type);
  const properties=['PLANNED','UNAVAILABLE'].includes(capability.status)?[]:listProperties({nodeType:type});
  const fields=properties.map(property=>Object.freeze({
    id:property.id,
    group:property.group,
    control:property.type,
    command:property.command,
    key:property.key??null,
    layoutContext:property.layoutContext??null,
    scope:property.responsive?'viewport':'node',
    reset:property.responsive?'inherit':'type-specific',
    resetContract:Object.freeze(property.responsive
      ? {status:'SUPPORTED',command:property.command,operation:'clear-override',effect:'inherit'}
      : {status:'TYPE_SPECIFIC',command:property.command,operation:'type-specific'}),
    initialValue:Object.hasOwn(property,'defaultValue')
      ? Object.freeze({status:'DECLARED',value:property.defaultValue,source:inspectorInitialValueSource(property)})
      : Object.freeze({status:'NOT_DECLARED',source:inspectorInitialValueSource(property)}),
    valueContract:getInspectorValueContract(property),
  }));
  return Object.freeze({
    type:typeof type==='string'?type:null,
    status:capability.status,
    acceptance:'NOT_CERTIFIED',
    fields:Object.freeze(fields),
    groups:Object.freeze([...new Set(fields.map(field=>field.group))]),
  });
}

// Content versions share the same gates as Inspector and server publication.
export {getElementContentContract} from './content-profiles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
