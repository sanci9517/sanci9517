import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
/** Read-only X-ray diagnostics for content that extends beyond a node box. */
export function measureStructureOverflow(element, tolerance = 1) {
  if (!element || (typeof element !== 'object' && typeof element !== 'function')) return [];
  const allowedTolerance = Number.isFinite(tolerance)
    ? Math.min(100, Math.max(0, tolerance))
    : 1;
  try {
    const clientWidth = Number(element.clientWidth);
    const clientHeight = Number(element.clientHeight);
    const scrollWidth = Number(element.scrollWidth);
    const scrollHeight = Number(element.scrollHeight);
    if (![clientWidth, clientHeight, scrollWidth, scrollHeight].every(Number.isFinite)) return [];
    const axes = [];
    if (scrollWidth - clientWidth > allowedTolerance) axes.push('x');
    if (scrollHeight - clientHeight > allowedTolerance) axes.push('y');
    return axes;
  } catch {
    return [];
  }
}

/** Read-only measurement of a rendered node crossing the active Canvas bounds. */
export function measureCanvasBoundaryOverflow(element, canvas, tolerance = 1) {
  if (!element || !canvas || (typeof element !== 'object' && typeof element !== 'function') ||
      (typeof canvas !== 'object' && typeof canvas !== 'function')) return [];
  const allowedTolerance = Number.isFinite(tolerance)
    ? Math.min(100, Math.max(0, tolerance))
    : 1;
  try {
    const nodeRect = element.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const values = [nodeRect.left, nodeRect.right, nodeRect.top, nodeRect.bottom,
      canvasRect.left, canvasRect.right, canvasRect.top, canvasRect.bottom];
    if (!values.every(Number.isFinite)) return [];
    const axes = [];
    if (nodeRect.left < canvasRect.left - allowedTolerance || nodeRect.right > canvasRect.right + allowedTolerance) axes.push('x');
    if (nodeRect.top < canvasRect.top - allowedTolerance || nodeRect.bottom > canvasRect.bottom + allowedTolerance) axes.push('y');
    return axes;
  } catch {
    return [];
  }
}


/**
 * Read-only description of CSS stacking contexts for the Editor X-ray overlay.
 * The caller supplies the computed style and parent layout so this helper can
 * be tested without a browser and never needs to mutate the Page Model.
 */
export function describeStackingContext(style, {isRoot = false, isFlexOrGridItem = false} = {}) {
  if (!style || typeof style !== 'object') return {creates: false, summary: '', reasons: []};
  const value = key => {
    try { return String(style[key] ?? '').trim().toLowerCase(); }
    catch { return ''; }
  };
  const reasons = [];
  const position = value('position') || 'static';
  const zIndex = value('zIndex') || 'auto';
  const opacity = Number(value('opacity') || '1');
  if (isRoot) reasons.push('gyökérelem');
  if (position === 'fixed' || position === 'sticky') reasons.push(`position: ${position}`);
  if (zIndex !== 'auto' && ['absolute', 'relative'].includes(position)) reasons.push(`z-index: ${zIndex}`);
  else if (zIndex !== 'auto' && isFlexOrGridItem) reasons.push(`flex/grid item z-index: ${zIndex}`);
  if (Number.isFinite(opacity) && opacity < 1) reasons.push(`opacity: ${opacity}`);
  for (const property of ['transform', 'translate', 'rotate', 'scale', 'filter', 'backdropFilter', 'webkitBackdropFilter', 'perspective']) {
    const current = value(property);
    if (current && current !== 'none' && current !== 'normal') reasons.push(property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`));
  }
  if (value('mixBlendMode') && value('mixBlendMode') !== 'normal') reasons.push('mix-blend-mode');
  if (value('isolation') === 'isolate') reasons.push('isolation');
  if (/(^|\s)(paint|layout|strict|content)(\s|$)/.test(value('contain'))) reasons.push(`contain: ${value('contain')}`);
  if (value('containerType') && value('containerType') !== 'normal') reasons.push(`container-type: ${value('containerType')}`);
  for (const property of ['clipPath', 'maskImage', 'webkitMaskImage']) {
    const current = value(property);
    if (current && current !== 'none') reasons.push(property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`));
  }
  const willChange = value('willChange').split(',').map(item => item.trim());
  const stackingProperties = new Set(['opacity', 'transform', 'translate', 'rotate', 'scale', 'filter', 'backdrop-filter', 'perspective', 'mix-blend-mode', 'clip-path', 'isolation', 'contain', 'mask', 'mask-image']);
  const stackingWillChange = willChange.filter(property => stackingProperties.has(property));
  if (stackingWillChange.length) reasons.push(`will-change: ${stackingWillChange.join(', ')}`);
  return {creates: reasons.length > 0, summary: reasons.join(' · '), reasons};
}

/** Bounded, read-only measured item spaces matching the declared CSS gaps. Coordinates remain in screen pixels. */
export function findStructureGapBands(rects, {columnGap=0,rowGap=0,scale=1,limit=100}={}) {
  if (!Array.isArray(rects) || rects.length>80 || !Number.isFinite(scale) || scale<=0) return [];
  const cap=Number.isFinite(limit)?Math.max(0,Math.min(100,Math.floor(limit))):100;
  const boxes=rects.filter(r=>r && [r.left,r.right,r.top,r.bottom].every(Number.isFinite) && r.right>r.left && r.bottom>r.top);
  const gaps=[];
  const seen=new Set();
  for(const [axis,declared] of [['x',columnGap],['y',rowGap]]) {
    if(!Number.isFinite(declared)||declared<=0)continue;
    const distance=declared*scale,tolerance=Math.max(.5,scale*.75);
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      if(gaps.length>=cap)return gaps;
      const a=boxes[i],b=boxes[j];
      const first=axis==='x'?(a.left<=b.left?a:b):(a.top<=b.top?a:b);
      const second=first===a?b:a;
      const start=axis==='x'?first.right:first.bottom;
      const end=axis==='x'?second.left:second.top;
      if(end<=start||Math.abs(end-start-distance)>tolerance)continue;
      const crossStart=axis==='x'?Math.max(a.top,b.top):Math.max(a.left,b.left);
      const crossEnd=axis==='x'?Math.min(a.bottom,b.bottom):Math.min(a.right,b.right);
      if(crossEnd-crossStart<=tolerance)continue;
      const band=axis==='x'?{axis,left:start,top:crossStart,width:end-start,height:crossEnd-crossStart}:{axis,left:crossStart,top:start,width:crossEnd-crossStart,height:end-start};
      const key=[band.axis,band.left,band.top,band.width,band.height].map(v=>typeof v==='number'?Math.round(v*10):v).join(':');
      if(!seen.has(key)){seen.add(key);gaps.push(band)}
    }
  }
  return gaps;
}

const PARITY_LIMIT=500;
export const PUBLIC_PARITY_STYLE_KEYS=Object.freeze([
  'boxSizing',
  'width','height','minWidth','maxWidth','minHeight','maxHeight','inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize','aspectRatio',
  'margin','marginTop','marginRight','marginBottom','marginLeft','marginInline','marginBlock','marginInlineStart','marginInlineEnd','marginBlockStart','marginBlockEnd','padding',
  'paddingTop','paddingRight','paddingBottom','paddingLeft',
  'paddingInline','paddingBlock','paddingInlineStart','paddingInlineEnd','paddingBlockStart','paddingBlockEnd',
  'overflow','overflowX','overflowY','scrollSnapType','scrollPadding','scrollPaddingInlineStart','scrollPaddingInlineEnd','scrollPaddingBlockStart','scrollPaddingBlockEnd',
  'scrollSnapAlign','scrollSnapStop','scrollMargin','scrollMarginInlineStart','scrollMarginInlineEnd','scrollMarginBlockStart','scrollMarginBlockEnd',
  'rowGap','columnGap','flexDirection','flexWrap','justifyContent','alignItems','alignContent',
  'gap','flexGrow','flexShrink','flexBasis','alignSelf','order',
  'gridTemplateColumns','gridTemplateRows','gridColumn','gridRow','gridAutoFlow','justifyItems','justifySelf','gridAutoRows','gridAutoColumns',
  'visibility','opacity','zIndex',
  'fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','textAlign','color',
  'backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','backgroundBlendMode','backgroundOrigin','backgroundClip',
  'borderWidth','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderStyle','borderColor',
  'borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor',
  'borderRadius','borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius','boxShadow',
  'fontStyle','fontVariantNumeric','fontKerning','fontOpticalSizing','fontVariantCaps','fontVariantLigatures','direction','textAlignLast',
  'textTransform','textDecoration','textDecorationStyle','textDecorationColor','textDecorationThickness','textUnderlineOffset','textWrap',
  'whiteSpace','textOverflow','lineClamp','overflowWrap','wordBreak','hyphens','wordSpacing','textIndent','textShadow',
  'filter','backdropFilter','mixBlendMode','isolation','transform','transformOrigin','rotate','scale','translate','writingMode','textOrientation','paintOrder',
  'webkitTextStrokeWidth','webkitTextStrokeColor','transition','animationName','animationDuration','animationDelay','animationTimingFunction'
]);
export const PUBLIC_PARITY_AUTHORED_STYLE_KEYS=Object.freeze([
  'width','height','minWidth','maxWidth','minHeight','maxHeight','inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize','aspectRatio',
  'margin','marginTop','marginRight','marginBottom','marginLeft','marginInline','marginBlock','marginInlineStart','marginInlineEnd','marginBlockStart','marginBlockEnd','padding',
  'paddingInline','paddingBlock','paddingInlineStart','paddingInlineEnd','paddingBlockStart','paddingBlockEnd',
  'overflow','overflowX','overflowY','scrollSnapType','scrollPadding','scrollPaddingInlineStart','scrollPaddingInlineEnd','scrollPaddingBlockStart','scrollPaddingBlockEnd',
  'scrollSnapAlign','scrollSnapStop','scrollMargin','scrollMarginInlineStart','scrollMarginInlineEnd','scrollMarginBlockStart','scrollMarginBlockEnd',
  'gap','flexGrow','flexShrink','flexBasis','alignSelf','order',
  'gridTemplateColumns','gridTemplateRows','gridColumn','gridRow','gridAutoFlow','justifyItems','justifySelf','gridAutoRows','gridAutoColumns',
  'webkitTextStrokeWidth','webkitTextStrokeColor','transition','animationName','animationDuration','animationDelay','animationTimingFunction',
  'fontFamily','color','fontStyle','fontVariantNumeric','fontKerning','fontOpticalSizing','fontVariantCaps','fontVariantLigatures','direction','textAlignLast',
  'backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','backgroundBlendMode','backgroundOrigin','backgroundClip',
  'borderWidth','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderStyle','borderColor',
  'borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor',
  'borderRadius','borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius','boxShadow',
  'textTransform','textDecoration','textDecorationStyle','textDecorationColor','textDecorationThickness','textUnderlineOffset','textWrap',
  'whiteSpace','textOverflow','lineClamp','overflowWrap','wordBreak','hyphens','wordSpacing','textIndent','textShadow',
  'filter','backdropFilter','mixBlendMode','isolation','transform','transformOrigin','rotate','scale','translate','writingMode','textOrientation','paintOrder'
]);
/** Compare inherited appearance only when the Page Model explicitly authors
 * the value. This avoids false positives from the Editor and public shell
 * having different theme defaults while retaining responsive overrides. */
export function hasExplicitParityStyle(node,key,device='desktop',registry){
  if(!node||typeof key!=='string')return false;
  const authored=value=>(typeof value==='string'&&value.trim()!=='')||(typeof value==='number'&&Number.isFinite(value));
  if(authored(node.style?.[key]))return true;
  const order=registry!==undefined?(isCompiledAuthoredBreakpointRegistry(registry)?registry.cascadeForScope(device):[]):device==='mobile'?['mobile','tablet','desktop']:device==='tablet'?['tablet','desktop']:['desktop'];
  return order.some(scope=>authored(node.responsive?.[scope]?.[key]));
}
/** A modern authored root with its implicit or explicit foreground (or
 * a versioned legacy root with an explicit authored ancestor foreground) owns its heading's inherited presentation. Do not apply
 * this contract to older branded template roots or to detached model nodes. */
export function authoredHeadingUsesInheritedPresentation(page,node,device='desktop',registry){
  const root=page?.nodes?.[page.rootId];
  if(node?.type!=='heading'||!root||root.type!=='root'||(root.metadata?.rootStyleVersion!==1&&root.metadata?.editorRootVersion!==1))return false;
  const seen=new Set();let parentId=node.parentId,hasForeground=false;
  for(let depth=0;parentId&&depth<129;depth++){
    if(seen.has(parentId))return false;seen.add(parentId);
    const parent=page.nodes[parentId];if(!parent)return false;
    if(hasExplicitParityStyle(parent,'color',device,registry))hasForeground=true;
    if(parentId===page.rootId)return hasForeground||root.metadata?.editorRootVersion===1;
    parentId=parent.parentId;
  }
  return false;
}
export function hasAuthoredParityStyle(page,node,key,device='desktop',registry){
  return hasExplicitParityStyle(node,key,device,registry)||(['color','textShadow'].includes(key)&&authoredHeadingUsesInheritedPresentation(page,node,device,registry));
}
// DOM CSSOM exposes the interoperable line clamp under its prefixed property
// even when the unprefixed shorthand is not implemented. Measure the actual
// text surface rather than its authoring/geometry wrapper. Unsupported CSSOM
// fields are empty strings, not undefined protocol values.
export function parityComputedValue(style,key,textSurfaceStyle=null){
  const surface=textSurfaceStyle&&['whiteSpace','textOverflow','lineClamp'].includes(key)?textSurfaceStyle:style;
  if(key==='lineClamp')return typeof surface.lineClamp==='string'&&surface.lineClamp?surface.lineClamp:(surface.webkitLineClamp||'');
  const value=surface[key];return typeof value==='string'?value:'';
}
// Only compensate for a real browser scrollbar in the requested viewport,
// never derive this dimension from measured node boxes.
export function validParityContentWidth(width,contentWidth){
  return Number.isInteger(width)&&Number.isInteger(contentWidth)&&contentWidth>0&&contentWidth<=width&&width-contentWidth<=40;
}
const finiteRect=value=>value&&['left','top','width','height'].every(key=>Number.isFinite(value[key]))&&value.width>=0&&value.height>=0;

/**
 * Compare the editor canvas with the server-rendered public preview.
 * Inputs are root-relative CSS-pixel measurements keyed by the stable Page
 * Model node ID; this stays read-only and deliberately does not compare the
 * editor chrome, outer page shell, or viewport zoom. The preview sends only
 * bounded measurements through an ephemeral BroadcastChannel; it never shares
 * its DOM with the Editor.
 */
export function compareRenderedNodeGeometry(canvasNodes,publicNodes,{tolerance=1}={}){
  if(!Array.isArray(canvasNodes)||!Array.isArray(publicNodes)||canvasNodes.length>PARITY_LIMIT||publicNodes.length>PARITY_LIMIT)return {ok:false,reason:'invalid-input',canvasOnly:[],publicOnly:[],geometry:[]};
  const normalize=items=>{
    const map=new Map();
    for(const item of items){
      if(!item||typeof item.id!=='string'||!item.id||item.id.length>180||!finiteRect(item.rect)||map.has(item.id)||!item.style||typeof item.style!=='object'||Array.isArray(item.style))return null;
      const style={};
      for(const key of PUBLIC_PARITY_STYLE_KEYS){const value=item.style[key];if(typeof value!=='string'||value.length>96)return null;style[key]=value}
      map.set(item.id,{rect:{left:item.rect.left,top:item.rect.top,width:item.rect.width,height:item.rect.height},display:typeof item.display==='string'?item.display:'',position:typeof item.position==='string'?item.position:'',style});
    }
    return map;
  };
  const canvas=normalize(canvasNodes),publicView=normalize(publicNodes);
  if(!canvas||!publicView)return {ok:false,reason:'invalid-node-measurement',canvasOnly:[],publicOnly:[],geometry:[]};
  const threshold=Number.isFinite(tolerance)?Math.max(0,Math.min(8,tolerance)):1;
  const canvasOnly=[],publicOnly=[],geometry=[];
  for(const [id,item] of canvas){
    const actual=publicView.get(id);
    if(!actual){canvasOnly.push(id);continue}
    const delta=Object.fromEntries(['left','top','width','height'].map(key=>[key,Math.round((actual.rect[key]-item.rect[key])*100)/100]));
    const styleDiff=PUBLIC_PARITY_STYLE_KEYS.filter(key=>item.style[key]!==actual.style[key]).map(key=>({property:key,canvas:item.style[key],public:actual.style[key]}));
    const changed=Object.entries(delta).some(([,value])=>Math.abs(value)>threshold)||item.display!==actual.display||item.position!==actual.position||styleDiff.length>0;
    if(changed)geometry.push({id,delta,canvas:{...item.rect,display:item.display,position:item.position},public:{...actual.rect,display:actual.display,position:actual.position},styleDiff});
  }
  for(const id of publicView.keys())if(!canvas.has(id))publicOnly.push(id);
  return {ok:true,reason:'',canvasCount:canvas.size,publicCount:publicView.size,canvasOnly,publicOnly,geometry};
}
