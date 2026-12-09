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
