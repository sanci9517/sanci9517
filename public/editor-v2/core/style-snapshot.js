import {isCompiledAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
import {parseInspectorGradient} from './background-gradient.js?v=20261203-editor-pro-authoring-v1';
import {parseInspectorShadows,parseInspectorFluidDimension,formatInspectorFluidDimension} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {ADVANCED_VISUAL_STYLE_KEYS,isAllowlistedAdvancedVisualStyle,STRICT_DESIGN_STYLE_KEYS,isAllowlistedDesignControlStyle,getProperty} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MEDIA_ASSET_ID} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
/*
 * A deliberately narrow, versioned appearance snapshot. Content, element
 * size, position and container layout are not part of this clipboard: applying
 * a visual style to another text element must not move or resize it.
 */

export const STYLE_SNAPSHOT_VERSION = 1;
export const AUTHORED_STYLE_SNAPSHOT_VERSION = 2;
export const STYLE_SNAPSHOT_PROPERTIES = Object.freeze([
  'color',
  'backgroundColor',
  'backgroundImage',
  'backgroundAssetId',
  'backgroundSize',
  'backgroundPosition',
  'backgroundRepeat',
  'backgroundBlendMode',
  'backgroundOrigin',
  'backgroundClip',
  'borderWidth',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'borderColor',
  'borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle',
  'borderTopColor','borderRightColor','borderBottomColor','borderLeftColor',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
  'boxShadow',
  'opacity',
  'filter',
  'backdropFilter',
  'mixBlendMode',
  'isolation',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontVariantNumeric','fontKerning','fontOpticalSizing','fontVariantCaps','fontVariantLigatures','direction','textAlignLast',
  'whiteSpace','textOverflow','lineClamp',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
  'textDecoration',
  'textDecorationStyle','textDecorationColor',
  'textDecorationThickness',
  'textUnderlineOffset',
  'textWrap',
  'overflowWrap',
  'wordBreak',
  'hyphens',
  'wordSpacing',
  'textIndent',
  'textShadow',
  'webkitTextStrokeWidth','webkitTextStrokeColor','paintOrder','textOrientation',
  'margin',
  'padding',
  'marginInline',
  'marginBlock',
  'paddingInline',
  'paddingBlock',
  'marginInlineStart','marginInlineEnd','marginBlockStart','marginBlockEnd',
  'paddingInlineStart','paddingInlineEnd','paddingBlockStart','paddingBlockEnd'
]);

const devices = Object.freeze(['desktop', 'tablet', 'mobile']);
const propertySet = new Set(STYLE_SNAPSHOT_PROPERTIES);

function pickProperties(source,nodeType) {
  const picked = {};
  for (const key of STYLE_SNAPSHOT_PROPERTIES) {
    let value = source?.[key];
    // Fluid font-size formulas cross the same finite grammar on capture and
    // paste, including unmarked legacy formulas and forged snapshots.
    if(key==='fontSize'&&typeof value==='string'&&/^(?:clamp|min|max)\(/i.test(value.trim())){
      const property=getProperty('typography.fontSize'),formula=parseInspectorFluidDimension(property,value);
      if(!formula)continue;
      value=formatInspectorFluidDimension(property,formula);
    }
    if(ADVANCED_VISUAL_STYLE_KEYS.includes(key)&&!isAllowlistedAdvancedVisualStyle(key,value,nodeType))continue;
    if(STRICT_DESIGN_STYLE_KEYS.includes(key)&&!isAllowlistedDesignControlStyle(key,value,nodeType))continue;
    if(key==='filter'&&!(typeof value==='string'&&getProperty('filter.effect').options.includes(value.trim())))continue;
    if(key==='backgroundImage'&&value!=='none'&&!parseInspectorGradient(value))continue;
    if(key==='backgroundAssetId'&&!(value==='none'||typeof value==='string'&&MEDIA_ASSET_ID.test(value)))continue;
    if (typeof value === 'string' && (value.length <= 256||(key==='boxShadow'&&parseInspectorShadows(value)))) picked[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) picked[key] = String(value);
  }
  return picked;
}

const validSite=value=>typeof value==='string'&&value.length>0&&value.length<=160&&value===value.trim();
const hasCustom=map=>Object.keys(map??{}).some(scope=>scope.startsWith('bp_'));
function snapshotScopes(node,context){
  if(context===undefined){if(hasCustom(node?.responsive))throw Error('A szerkesztett töréspont stílusa nem másolható régi formátumba.');return devices;}
  if(!validSite(context?.siteId)||!isCompiledAuthoredBreakpointRegistry(context?.registry)||!context.registry.isValidResponsiveMap(node?.responsive))throw Error('A töréspont vagy a webhely nem ellenőrizhető.');
  return context.registry.ids;
}
export function captureStyleSnapshot(node,context) {
  if (!node || typeof node !== 'object' || !node.id) {
    throw new Error('Nincs másolható elemstílus.');
  }
  const scopes=snapshotScopes(node,context),responsive = {};
  for (const device of scopes) responsive[device] = pickProperties(node.responsive?.[device],node.type);
  return Object.freeze({
    version: context===undefined?STYLE_SNAPSHOT_VERSION:AUTHORED_STYLE_SNAPSHOT_VERSION,
    ...(context===undefined?{}:{siteId:context.siteId,registry:context.registry.registry}),
    sourceNodeId: node.id,
    style: Object.freeze(pickProperties(node.style,node.type)),
    responsive: Object.freeze(Object.fromEntries(
      scopes.map(device => [device, Object.freeze(responsive[device])])
    ))
  });
}

/** Replace only copyable appearance values, retaining content and geometry. */
export function applyStyleSnapshot(node, snapshot,context) {
  if (!node || typeof node !== 'object') throw new Error('A cél elem nem található.');
  const scopes=snapshotScopes(node,context);
  if (snapshot?.version !== (context===undefined?STYLE_SNAPSHOT_VERSION:AUTHORED_STYLE_SNAPSHOT_VERSION) || !snapshot.style || !snapshot.responsive || context===undefined&&hasCustom(snapshot.responsive)) {
    throw new Error('A stílusmásolat nem támogatott vagy sérült.');
  }

  if(context!==undefined&&(snapshot.siteId!==context.siteId||!compareAuthoredBreakpointRegistries(snapshot.registry,context.registry.registry).compatibleForTransfer||!context.registry.isValidResponsiveMap(snapshot.responsive)||Object.keys(snapshot.responsive).length!==scopes.length||!scopes.every(id=>Object.hasOwn(snapshot.responsive,id))))throw Error('A stílusmásolat más webhelyhez vagy eltérő töréspontokhoz tartozik.');
  const style = { ...(node.style ?? {}) };
  for (const key of propertySet) delete style[key];
  Object.assign(style, pickProperties(snapshot.style,node.type));

  const responsive = Object.fromEntries(scopes.map(device => {
    const values = { ...(node.responsive?.[device] ?? {}) };
    for (const key of propertySet) delete values[key];
    Object.assign(values, pickProperties(snapshot.responsive?.[device],node.type));
    return [device, values];
  }));
  return { style, responsive };
}
