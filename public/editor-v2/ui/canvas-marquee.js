function normalizedRect(left, top, right, bottom) {
  return {
    left: Math.min(left, right),
    top: Math.min(top, bottom),
    right: Math.max(left, right),
    bottom: Math.max(top, bottom)
  };
}

export function marqueeRect(start, end) {
  return normalizedRect(start.x, start.y, end.x, end.y);
}

export function marqueeNodeIds(canvas, page, rect) {
  if (!canvas || !page?.nodes || !rect) return [];
  const canvasBox = canvas.getBoundingClientRect();
  const hits = [];
  const hitIds = new Set();
  for (const element of canvas.querySelectorAll('.node[data-node-id]')) {
    const id = element.dataset.nodeId;
    if (!id || id === page.rootId || !Object.hasOwn(page.nodes, id) || !element.getClientRects().length) continue;
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    if (style?.visibility === 'hidden' || style?.display === 'none') continue;
    const viewportBox = element.getBoundingClientRect();
    const box = {
      left: viewportBox.left - canvasBox.left + canvas.scrollLeft,
      top: viewportBox.top - canvasBox.top + canvas.scrollTop,
      right: viewportBox.right - canvasBox.left + canvas.scrollLeft,
      bottom: viewportBox.bottom - canvasBox.top + canvas.scrollTop
    };
    if (box.right <= rect.left || box.left >= rect.right || box.bottom <= rect.top || box.top >= rect.bottom) continue;
    hits.push({ id, element });
    hitIds.add(id);
  }
  // Select the outermost hit node only. Nested nodes remain reachable through
  // Layers, while a canvas gesture cannot accidentally select parent and child.
  return hits.filter(({ element }) => {
    let parent = element.parentElement?.closest('.node[data-node-id]');
    while (parent && parent !== canvas) {
      if (hitIds.has(parent.dataset.nodeId)) return false;
      parent = parent.parentElement?.closest('.node[data-node-id]');
    }
    return true;
  }).map(({ id }) => id);
}

export function mergeMarqueeSelection(previous, hitIds, additive = false) {
  const hits = [...new Set((Array.isArray(hitIds) ? hitIds : []).filter(id => typeof id === 'string' && id))];
  const oldIds = Array.isArray(previous?.ids) ? previous.ids.filter(id => typeof id === 'string' && id) : [];
  const ids = additive ? [...new Set([...oldIds, ...hits])] : hits;
  const primaryId = hits.at(-1) || (additive && ids.includes(previous?.primaryId) ? previous.primaryId : ids.at(-1) || null);
  return { ids, primaryId };
}

export function createCanvasMarqueeController({ canvas, getPage, getScope = () => null, getSelection, setSelection, render, enabled = () => true }) {
  if (!canvas || typeof getPage !== 'function' || typeof getSelection !== 'function' || typeof setSelection !== 'function') {
    throw new TypeError('Canvas marquee requires a canvas and selection accessors.');
  }
  let active = null;
  let suppressClick = false;
  let suppressTimer = null;

  function point(event) {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left + canvas.scrollLeft, y: event.clientY - box.top + canvas.scrollTop };
  }
  function updateOverlay(end) {
    if (!active.overlay) {
      active.overlay = canvas.ownerDocument.createElement('div');
      active.overlay.className = 'canvas-marquee-selection';
      active.overlay.setAttribute('aria-hidden', 'true');
      canvas.append(active.overlay);
    }
    const rect = marqueeRect(active.start, end);
    active.overlay.style.left = `${rect.left}px`;
    active.overlay.style.top = `${rect.top}px`;
    active.overlay.style.width = `${rect.right - rect.left}px`;
    active.overlay.style.height = `${rect.bottom - rect.top}px`;
  }
  function onPointerDown(event) {
    if (active || event.button !== 0 || event.pointerType === 'touch' || !enabled()) return;
    const page = getPage();
    if (!page?.rootId) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('button,input,select,textarea,summary,a,video,audio,[contenteditable="true"]')) return;
    const node = target?.closest('.node[data-node-id]');
    if (node && node.dataset.nodeId !== page.rootId) return;
    active = { pointerId: event.pointerId, pageId: page.id, scope: getScope(), start: point(event), additive: Boolean(event.shiftKey || event.ctrlKey || event.metaKey), moved: false, overlay: null };
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    event.preventDefault();
    event.stopPropagation();
  }
  function onPointerMove(event) {
    if (!active || active.pointerId !== event.pointerId) return;
    const end = point(event);
    if (!active.moved && Math.hypot(end.x - active.start.x, end.y - active.start.y) < 3) return;
    active.moved = true;
    updateOverlay(end);
    event.preventDefault();
    event.stopPropagation();
  }
  function onPointerUp(event) {
    if (!active || active.pointerId !== event.pointerId) return;
    const gesture = active;
    active = null;
    gesture.overlay?.remove();
    try { canvas.releasePointerCapture(event.pointerId); } catch {}
    if (!gesture.moved) return;
    const page = getPage();
    if (!page || page.id !== gesture.pageId || getScope() !== gesture.scope || !enabled()) return;
    const rect = marqueeRect(gesture.start, point(event));
    const hits = marqueeNodeIds(canvas, page, rect);
    const next = mergeMarqueeSelection(getSelection(), hits, gesture.additive);
    setSelection(next.ids, next.primaryId);
    render?.();
    suppressClick = true;
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => { suppressClick = false; suppressTimer = null; }, 0);
    event.preventDefault();
    event.stopPropagation();
  }
  function onPointerCancel(event) {
    if (!active || active.pointerId !== event.pointerId) return;
    const gesture = active;
    active = null;
    gesture.overlay?.remove();
    try { canvas.releasePointerCapture(event.pointerId); } catch {}
  }
  canvas.addEventListener('pointerdown', onPointerDown, { capture: true });
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('lostpointercapture', onPointerCancel);
  return {
    consumeClick() {
      if (!suppressClick) return false;
      suppressClick = false;
      clearTimeout(suppressTimer);
      suppressTimer = null;
      return true;
    },
    destroy() {
      active?.overlay?.remove();
      active = null;
      clearTimeout(suppressTimer);
      canvas.removeEventListener('pointerdown', onPointerDown, { capture: true });
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onPointerCancel);
    }
  };
}
