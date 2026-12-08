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
