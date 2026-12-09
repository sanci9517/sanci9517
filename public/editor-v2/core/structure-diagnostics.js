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
