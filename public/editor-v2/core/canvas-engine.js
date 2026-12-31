/*
 * Sanci9517 Visual Editor v2 — Canvas Engine foundation.
 *
 * The Page Model remains the only source of truth. This module resolves the
 * active responsive style and maps canonical node geometry to the editor DOM.
 * It does not persist DOM state and it does not mutate the Page Model.
 */

import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {validateDesignControlStyles} from './inspector-style-contract.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { resolveResponsiveValue } from './responsive.js?v=20261203-editor-components-responsive-v2';
import { contentDefaults } from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import { backgroundImageValue, legacyBackgroundColor, legacyBackgroundCompound, MEDIA_ASSET_ID } from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { isAllowlistedMotionStyle } from './motion-style.js?v=20261205-motion-components-v1&yts=L';
import {ADVANCED_VISUAL_STYLE_KEYS,isAllowlistedAdvancedVisualStyle,STRICT_DESIGN_STYLE_KEYS,isAllowlistedDesignControlStyle,getFluidDimensionProperty} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {previewFluidDimension} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {fontFamilyStack} from './font-registry.js?v=20261222-res013-font-registry-v3';
export {legacyBackgroundColor} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';

export const STYLE_MAP = Object.freeze({
  width: 'width',
  height: 'height',
  minWidth: 'minWidth',
  maxWidth: 'maxWidth',
  minHeight: 'minHeight',
  maxHeight: 'maxHeight',
  inlineSize:'inlineSize',
  blockSize:'blockSize',
  minInlineSize:'minInlineSize',
  maxInlineSize:'maxInlineSize',
  minBlockSize:'minBlockSize',
  maxBlockSize:'maxBlockSize',
  writingMode:'writingMode',
  aspectRatio:'aspectRatio',
  rotate:'rotate',
  scale:'scale',
  transformOrigin:'transformOrigin',
  translate:'translate',
  filter:'filter',
  backdropFilter:'backdropFilter',
  mixBlendMode:'mixBlendMode',
  isolation:'isolation',
  transition:'transition',
  animationName:'animationName',
  animationDuration:'animationDuration',
  animationDelay:'animationDelay',
  animationTimingFunction:'animationTimingFunction',
  display: 'display',
  flexDirection: 'flexDirection',
  justifyContent: 'justifyContent',
  alignItems: 'alignItems',
  alignContent:'alignContent',
  justifyItems:'justifyItems',
  justifySelf:'justifySelf',
  alignSelf: 'alignSelf',
  flexWrap: 'flexWrap',
  flexGrow: 'flexGrow',
  flexShrink: 'flexShrink',
  flexBasis: 'flexBasis',
  order: 'order',
  gap: 'gap',
  rowGap: 'rowGap',
  columnGap: 'columnGap',
  gridTemplateColumns: 'gridTemplateColumns',
  gridTemplateRows: 'gridTemplateRows',
  gridColumn: 'gridColumn',
  gridRow: 'gridRow',
  gridAutoFlow:'gridAutoFlow',
  gridAutoRows:'gridAutoRows',
  gridAutoColumns:'gridAutoColumns',
  overflow: 'overflow',
  overflowX:'overflowX',
  overflowY:'overflowY',
  scrollSnapType:'scrollSnapType',
  scrollPadding:'scrollPadding',
  scrollSnapAlign:'scrollSnapAlign',
  scrollSnapStop:'scrollSnapStop',
  scrollMargin:'scrollMargin',
  scrollPaddingInlineStart:'scrollPaddingInlineStart',scrollPaddingInlineEnd:'scrollPaddingInlineEnd',
  scrollPaddingBlockStart:'scrollPaddingBlockStart',scrollPaddingBlockEnd:'scrollPaddingBlockEnd',
  scrollMarginInlineStart:'scrollMarginInlineStart',scrollMarginInlineEnd:'scrollMarginInlineEnd',
  scrollMarginBlockStart:'scrollMarginBlockStart',scrollMarginBlockEnd:'scrollMarginBlockEnd',
  color: 'color',
  backgroundColor: 'backgroundColor',
  backgroundImage: 'backgroundImage',
  backgroundSize: 'backgroundSize',
  backgroundPosition: 'backgroundPosition',
  backgroundRepeat: 'backgroundRepeat',
  backgroundBlendMode:'backgroundBlendMode',
  backgroundOrigin:'backgroundOrigin',
  backgroundClip:'backgroundClip',
  borderWidth: 'borderWidth',
  borderTopWidth:'borderTopWidth',
  borderRightWidth:'borderRightWidth',
  borderBottomWidth:'borderBottomWidth',
  borderLeftWidth:'borderLeftWidth',
  borderStyle: 'borderStyle',
  borderColor: 'borderColor',
  borderTopStyle:'borderTopStyle',
  borderRightStyle:'borderRightStyle',
  borderBottomStyle:'borderBottomStyle',
  borderLeftStyle:'borderLeftStyle',
  borderTopColor:'borderTopColor',
  borderRightColor:'borderRightColor',
  borderBottomColor:'borderBottomColor',
  borderLeftColor:'borderLeftColor',
  borderRadius: 'borderRadius',
  borderTopLeftRadius: 'borderTopLeftRadius',
  borderTopRightRadius: 'borderTopRightRadius',
  borderBottomRightRadius: 'borderBottomRightRadius',
  borderBottomLeftRadius: 'borderBottomLeftRadius',
  boxShadow: 'boxShadow',
  opacity: 'opacity',
  fontFamily: 'fontFamily',
  fontSize: 'fontSize',
  fontWeight: 'fontWeight',
  fontStyle: 'fontStyle',
  fontVariantNumeric:'fontVariantNumeric',
  fontOpticalSizing:'fontOpticalSizing',
  fontVariantCaps:'fontVariantCaps',
  fontVariantLigatures:'fontVariantLigatures',
  direction:'direction',
  textAlignLast:'textAlignLast',
  fontKerning:'fontKerning',
  lineHeight: 'lineHeight',
  letterSpacing: 'letterSpacing',
  textAlign: 'textAlign',
  textTransform: 'textTransform',
  textDecoration: 'textDecoration',
  textDecorationStyle:'textDecorationStyle',
  textDecorationColor:'textDecorationColor',
  textDecorationThickness:'textDecorationThickness',
  textUnderlineOffset:'textUnderlineOffset',
  textWrap: 'textWrap',
  overflowWrap: 'overflowWrap',
  wordBreak:'wordBreak',
  hyphens:'hyphens',
  wordSpacing: 'wordSpacing',
  textIndent: 'textIndent',
  textShadow: 'textShadow',
  webkitTextStrokeWidth:'WebkitTextStrokeWidth',
  webkitTextStrokeColor:'WebkitTextStrokeColor',
  paintOrder:'paintOrder',
  textOrientation:'textOrientation',
  zIndex: 'zIndex',
  margin: 'margin',
  padding: 'padding',
  marginInline:'marginInline',
  marginBlock:'marginBlock',
  paddingInline:'paddingInline',
  paddingBlock:'paddingBlock',
  marginInlineStart:'marginInlineStart',marginInlineEnd:'marginInlineEnd',
  marginBlockStart:'marginBlockStart',marginBlockEnd:'marginBlockEnd',
  paddingInlineStart:'paddingInlineStart',paddingInlineEnd:'paddingInlineEnd',
  paddingBlockStart:'paddingBlockStart',paddingBlockEnd:'paddingBlockEnd',
  position: 'position',
  left: 'left',
  top: 'top'
});

// Stored JSON values may be malformed objects with no usable toString.
// Public and Canvas CSS rendering must never coerce those into a value or throw.
export function safeCssText(value) {
  return typeof value==='string'?value:typeof value==='number'&&Number.isFinite(value)?String(value):'';
}

// Offsets are stored separately from CSS `position` so dragging remains a
// simple responsive edit. CSS ignores left/top on static elements, therefore
// every renderer must make the node positioned when an offset is present.
export function needsRelativeOffsetPosition(style = {}) {
  const hasOffset = [style.x, style.y].some(value => safeCssText(value) !== '');
  return hasOffset && (!style.position || style.position === 'static');
}

const checkedStyleKeys=new Set([...ADVANCED_VISUAL_STYLE_KEYS,...STRICT_DESIGN_STYLE_KEYS]);
const isCheckedStyle=(key,value,type)=>isAllowlistedAdvancedVisualStyle(key,value,type)&&isAllowlistedDesignControlStyle(key,value,type);
export function resolveNodeStyle(node, device = 'desktop',registry) {
  const authored=registry!==undefined;
  if(authored&&(!isCompiledAuthoredBreakpointRegistry(registry)||!registry.ids.includes(device)||!validateDesignControlStyles(node,registry))||!authored&&(Object.keys(node?.responsive||{}).some(scope=>scope.startsWith('bp_'))||typeof device==='string'&&device.startsWith('bp_')))throw Error('Érvénytelen vagy hiányzó szerkesztett töréspont-regiszter.');
  // Built-in element defaults use the corresponding legacy scope, not custom
  // labels or guessed device widths. Physical CSS/widget behavior keeps its
  // independent actual viewport rule; this resolver handles authored styles.
  const defaultDevice=authored?registry.legacyScopeForScope(device):device;
  const base = { ...contentDefaults(node,defaultDevice),...(node?.style ?? {}) };
  const ids=authored?registry.ids:['desktop','tablet','mobile'];
  const properties = new Set([...Object.keys(base),...ids.flatMap(id=>Object.keys(node?.responsive?.[id]??{}))]);
  const resolve=(property,scope)=>authored?registry.resolveResponsiveValue(node?.responsive,property,scope):resolveResponsiveValue(node?.responsive,property,scope);
  for (const property of properties) {
    if(checkedStyleKeys.has(property)){
      // Preserve the existing own-value/prototype-safe resolver. Malformed
      // imported overrides must not mask a wider valid effect.
      const scopes=authored?registry.cascadeForScope(device):device==='mobile'?['mobile','tablet','desktop']:device==='tablet'?['tablet','desktop']:device==='desktop'?['desktop']:[];
      for(const scope of scopes){
        const {value}=resolve(property,scope);
        if(isCheckedStyle(property,value,node?.type)){base[property]=value;break}
      }
      continue;
    }
    const resolved=resolve(property,device);
    if(resolved.value!==undefined)base[property]=resolved.value;
  }
  // Both Canvas and published page call this resolver. New effect keys must
  // match the same finite registry values even for unmarked/legacy JSON.
  for(const key of checkedStyleKeys){
    if(Object.hasOwn(base,key)&&!isCheckedStyle(key,base[key],node?.type))delete base[key];
  }
  return base;
}

// Plain text is a separate editable surface in Canvas; never clamp its wrapper or
// text while editing. The public renderer uses the same declarations on its leaf.
export function textPresentationStyle(node,style=resolveNodeStyle(node)){
  if(!['heading','text'].includes(node?.type))return {};
  const out={};
  if(isAllowlistedDesignControlStyle('whiteSpace',style.whiteSpace,node.type))out.whiteSpace=style.whiteSpace;
  const line=isAllowlistedDesignControlStyle('lineClamp',style.lineClamp,node.type)?style.lineClamp:'none';
  const overflow=isAllowlistedDesignControlStyle('textOverflow',style.textOverflow,node.type)?style.textOverflow:null;
  if(line==='1'||(line==='none'&&overflow)){
    Object.assign(out,{whiteSpace:'nowrap',overflow:'hidden',textOverflow:overflow||'ellipsis'});
  }else if(line!=='none'){
    Object.assign(out,{whiteSpace:'normal',overflow:'hidden',display:'-webkit-box',WebkitBoxOrient:'vertical',WebkitLineClamp:line});
  }
  return out;
}

export function applyNodeStyle(element, node, device = 'desktop', {viewportWidth,viewportHeight,rootMinHeight=400,registry}={}) {
  const style = resolveNodeStyle(node, device,registry);
  element.style.cssText = '';

  // The public page renderer uses its .visual-editor-canvas root as a
  // vertical flex layout even when the root has no authored style. Canvas
  // renders that virtual root as a normal node, so mirror the renderer's
  // defaults here before applying authored declarations below.
  if(node?.type==='root'){
    element.style.display='flex';
    element.style.flexDirection='column';
    element.style.gap='18px';
    element.style.minHeight=`${Number.isFinite(rootMinHeight)?Math.max(0,Math.min(2560,rootMinHeight)):400}px`;
  }

  const rootStyleEnabled=node?.type!=='root'||node.metadata?.rootStyleVersion===1||node.metadata?.editorRootVersion===1;
  const legacyBackground=rootStyleEnabled?legacyBackgroundColor(style.background):'';
  const legacyCompound=rootStyleEnabled?legacyBackgroundCompound(style.background):null;
  if (legacyBackground) element.style.background=legacyBackground;
  else if(legacyCompound?.color)element.style.backgroundColor=legacyCompound.color;

  // Older documents may contain the CSS border shorthand. Apply it as a
  // fallback before Inspector longhands so responsive edits take precedence.
  const border=safeCssText(style.border);
  if (border) element.style.border = border;

  // Canonical order matters for shorthand/longhand pairs such as border radius.
  // The public renderer also emits declarations in STYLE_MAP order.
  for (const [property, cssProperty] of Object.entries(STYLE_MAP)) {
    if(property==='backgroundImage')continue;
    if(!isAllowlistedMotionStyle(property,style[property]))continue;
    const raw = safeCssText(style[property]);
    // An absent family inherits from its parent in the public renderer. Do not
    // turn that absence into an Editor-only fallback declaration.
    if(property==='fontFamily'&&!raw)continue;
    const fluidProperty=getFluidDimensionProperty(property);
    const value=property==='fontFamily'?fontFamilyStack(raw):Number.isFinite(viewportHeight)&&/^-?\d+(?:\.\d+)?vh$/.test(raw)?`${Number((parseFloat(raw)*viewportHeight/100).toFixed(4))}px`:fluidProperty?previewFluidDimension(fluidProperty,raw,viewportWidth):raw;
    if (!cssProperty || value === '') continue;
    // CSSOM uses the leading-hyphen vendor spelling; this also matches the
    // public STYLE_MAP declaration serializer.
    if(cssProperty.startsWith('Webkit')&&typeof element.style.setProperty==='function'){
      element.style.setProperty(cssProperty.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase()),value);
    }else element.style[cssProperty] = value;
  }
  element.style.backgroundImage=backgroundImageValue(style,{editor:true,legacyBackground:rootStyleEnabled});
  if(typeof style.backgroundAssetId==='string'&&MEDIA_ASSET_ID.test(style.backgroundAssetId)){
    if(!safeCssText(style.backgroundSize))element.style.backgroundSize='cover';
    if(!safeCssText(style.backgroundPosition))element.style.backgroundPosition='center center';
    if(!safeCssText(style.backgroundRepeat))element.style.backgroundRepeat='no-repeat';
  }

  const x=safeCssText(style.x),y=safeCssText(style.y);
  if (x) element.style.left = x;
  if (y) element.style.top = y;
  if (needsRelativeOffsetPosition(style)) element.style.position = 'relative';

  return style;
}

export function getNodeGeometry(node, device = 'desktop',registry) {
  const style = resolveNodeStyle(node, device,registry);
  return {
    x: style.x ?? '0px',
    y: style.y ?? '0px',
    width: style.width ?? 'auto',
    height: style.height ?? 'auto'
  };
}

export const CANVAS_ENGINE = Object.freeze({
  resolveNodeStyle,
  applyNodeStyle,
  getNodeGeometry
});
