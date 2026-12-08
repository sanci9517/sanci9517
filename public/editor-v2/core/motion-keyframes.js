// EDT-040 M2: finite, typed per-node keyframes. Native Web Animations only.
// Inspired by Motion v12.23.24's MIT-licensed WAAPI offset/timing adapter;
// this implementation deliberately has no dependency, fill retention or repeats.
const DEVICES = Object.freeze(['desktop', 'tablet', 'mobile']);
const own = (value, key) => Object.hasOwn(value, key);
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
const exact = (value, keys) => record(value) && Reflect.ownKeys(value).every(key => keys.includes(key)) &&
  keys.every(key => own(value, key) && Object.getOwnPropertyDescriptor(value, key)?.get === undefined &&
    Object.getOwnPropertyDescriptor(value, key)?.set === undefined);
const number = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && number(value, min, max);
const clone = value => structuredClone(value);
const fail = message => { throw new Error(`Kulcskockás animáció: ${message}`); };
export const MOTION_KEYFRAME_LIMITS = Object.freeze({ minFrames: 2, maxFrames: 8, maxNodes: 64,
  minDuration: 120, maxDuration: 2000, maxDelay: 1000 });
export const MOTION_KEYFRAME_EASINGS = Object.freeze(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(0.22,1,0.36,1)']);
export const MOTION_KEYFRAME_TRIGGERS = Object.freeze(['on-load', 'in-view']);
export const MOTION_KEYFRAME_TRACKS = Object.freeze([
  Object.freeze({ key: 'opacity', label: 'Átlátszóság ×', min: 0, max: 1, step: 0.05, neutral: 1 }),
  Object.freeze({ key: 'x', label: 'X · px', min: -64, max: 64, step: 1, neutral: 0 }),
  Object.freeze({ key: 'y', label: 'Y · px', min: -64, max: 64, step: 1, neutral: 0 }),
  Object.freeze({ key: 'scale', label: 'Méret ×', min: 0.8, max: 1.2, step: 0.01, neutral: 1 }),
  Object.freeze({ key: 'rotate', label: 'Forgatás · °', min: -15, max: 15, step: 1, neutral: 0 })
]);
const FRAME_KEYS = ['offset', ...MOTION_KEYFRAME_TRACKS.map(track => track.key)];
const TIMELINE_KEYS = ['trigger', 'duration', 'delay', 'easing', 'frames'];
const SCOPE_KEYS = ['version', ...DEVICES];
export const neutralMotionFrame = offset => ({ offset, ...Object.fromEntries(MOTION_KEYFRAME_TRACKS.map(track => [track.key, track.neutral])) });
export function defaultMotionKeyframes() {
  return { trigger: 'on-load', duration: 600, delay: 0, easing: 'ease-out',
    frames: [{ ...neutralMotionFrame(0), opacity: 0.4, y: 12 }, neutralMotionFrame(100)] };
}

// Schema is exhaustive and JSON-only. No property names, CSS snippets, easing
// expressions, composed strings, unbounded timing or duplicate offsets.
export function validateMotionTimeline(timeline) {
  if (!exact(timeline, TIMELINE_KEYS)) fail('ismeretlen idővonalmező.');
  if (!MOTION_KEYFRAME_TRIGGERS.includes(timeline.trigger)) fail('ismeretlen indítás.');
  if (!MOTION_KEYFRAME_EASINGS.includes(timeline.easing)) fail('ismeretlen időzítési görbe.');
  if (!integer(timeline.duration, MOTION_KEYFRAME_LIMITS.minDuration, MOTION_KEYFRAME_LIMITS.maxDuration) ||
      !integer(timeline.delay, 0, MOTION_KEYFRAME_LIMITS.maxDelay)) fail('az időtartam vagy késleltetés tartományon kívüli.');
  const frames = timeline.frames;
  if (!Array.isArray(frames) || frames.length < MOTION_KEYFRAME_LIMITS.minFrames || frames.length > MOTION_KEYFRAME_LIMITS.maxFrames ||
      Reflect.ownKeys(frames).length !== frames.length + 1 ||
      Array.from({ length: frames.length }, (_, index) => String(index)).some(key =>
        !own(frames, key) || !own(Object.getOwnPropertyDescriptor(frames, key), 'value'))) fail('2–8 kulcskocka szükséges.');
  let previous = -1;
  for (const [index, frame] of frames.entries()) {
    if (!exact(frame, FRAME_KEYS) || !integer(frame.offset, 0, 100) || frame.offset <= previous) fail('a százalékos pozíciók legyenek egyediek és növekvők.');
    previous = frame.offset;
    if ((index === 0 && frame.offset !== 0) || (index === frames.length - 1 && frame.offset !== 100)) fail('0% és 100% végpont szükséges.');
    for (const track of MOTION_KEYFRAME_TRACKS) {
      if (!number(frame[track.key], track.min, track.max)) fail(`${track.label}: tartományon kívüli érték.`);
      if (index === frames.length - 1 && frame[track.key] !== track.neutral) fail('a 100%-os végpont maradjon semleges.');
    }
  }
  return true;
}

// Frame structure edits preserve both endpoint anchors and all track values.
// This pure helper is used by Inspector button state and editing alike; no
// sorting or coercion of invalid user offsets is performed implicitly.
export function canEditMotionFrame(timeline, operation, index) {
  try { validateMotionTimeline(timeline); } catch { return false; }
  const frames = timeline.frames, last = frames.length - 1;
  if (operation === 'insert-largest') return frames.length < MOTION_KEYFRAME_LIMITS.maxFrames &&
    frames.some((frame, i) => i < last && frames[i + 1].offset - frame.offset >= 2);
  if (!integer(index, 0, last)) return false;
  if (operation === 'insert-after' || operation === 'duplicate-after') return frames.length < MOTION_KEYFRAME_LIMITS.maxFrames &&
    index < last && frames[index + 1].offset - frames[index].offset >= 2;
  if (operation === 'earlier') return index > 1 && index < last;
  if (operation === 'later') return index > 0 && index < last - 1;
  if (operation === 'remove') return index > 0 && index < last;
  return false;
}
export function editMotionFrame(timeline, operation, index) {
  if (!canEditMotionFrame(timeline, operation, index)) return null;
  const next = clone(timeline), frames = next.frames;
  if (operation === 'insert-largest') {
    let gap = -1;
    for (let cursor = 0; cursor < frames.length - 1; cursor++) {
      const span = frames[cursor + 1].offset - frames[cursor].offset;
      if (span > gap) { gap = span; index = cursor; }
    }
    operation = 'insert-after';
  }
  if (operation === 'insert-after' || operation === 'duplicate-after') {
    const left = frames[index], right = frames[index + 1], offset = Math.floor((left.offset + right.offset) / 2);
    const frame = neutralMotionFrame(offset);
    for (const track of MOTION_KEYFRAME_TRACKS) frame[track.key] = operation === 'duplicate-after' ? left[track.key] :
      Math.round((left[track.key] + (right[track.key] - left[track.key]) * ((offset - left.offset) / (right.offset - left.offset))) * 100) / 100;
    frames.splice(++index, 0, frame);
  } else if (operation === 'remove') {
    frames.splice(index, 1); index = Math.min(index, frames.length - 1);
  } else {
    const target = index + (operation === 'earlier' ? -1 : 1), time = frames[target].offset;
    frames[target].offset = frames[index].offset; frames[index].offset = time;
    [frames[index], frames[target]] = [frames[target], frames[index]];
    index = target;
  }
  validateMotionTimeline(next);
  return { timeline: next, index };
}

function validateScopes(value) {
  if (!record(value) || !own(value, 'version') ||
      Reflect.ownKeys(value).some(key => !SCOPE_KEYS.includes(key) || !own(Object.getOwnPropertyDescriptor(value, key), 'value')) || value.version !== 1) fail('ismeretlen verzió vagy eszköz.');
  if (!DEVICES.some(device => own(value, device))) fail('üres eszközlista.');
  for (const device of DEVICES) if (own(value, device) && value[device] !== null) validateMotionTimeline(value[device]);
}
export function validateMotionKeyframes(node) {
  if (!node?.metadata || !own(node.metadata, 'motionKeyframes')) return;
  if (node.type === 'root') fail('az oldal gyökere nem animálható.');
  validateScopes(node.metadata.motionKeyframes);
}
export function validatePageMotionKeyframes(page) {
  let active = 0;
  for (const node of Object.values(page?.nodes || {})) {
    validateMotionKeyframes(node);
    const scopes = node?.metadata?.motionKeyframes;
    if (scopes && DEVICES.some(device => own(scopes, device) && scopes[device] != null)) active++;
    if (active > MOTION_KEYFRAME_LIMITS.maxNodes) fail(`oldalanként legfeljebb ${MOTION_KEYFRAME_LIMITS.maxNodes} animált elem engedélyezett.`);
  }
}

// Public/read paths fail closed to a static element when persisted legacy data
// is invalid; a corrupt narrower override never silently starts wider motion.
export function resolveMotionKeyframes(node, device = 'desktop') {
  const fallback = { timeline: null, source: null, inherited: false };
  const scopes = node?.metadata && own(node.metadata, 'motionKeyframes') ? node.metadata.motionKeyframes : null;
  if (!scopes || node?.type === 'root' || !DEVICES.includes(device)) return fallback;
  try { validateScopes(scopes); } catch { return fallback; }
  const index = DEVICES.indexOf(device);
  for (let cursor = index; cursor >= 0; cursor--) {
    const source = DEVICES[cursor];
    if (own(scopes, source)) return { timeline: scopes[source], source, inherited: source !== device };
  }
  return fallback;
}

// Preserve unrelated metadata. Undefined means reset current scope; null means
// explicitly turn custom timeline off, including inherited desktop motion.
export function patchMotionKeyframes(node, device, value) {
  if (!DEVICES.includes(device) || node?.type === 'root') fail('nem támogatott elem/eszköz.');
  if (value !== undefined && value !== null) validateMotionTimeline(value);
  const metadata = { ...(node?.metadata || {}) };
  let scopes = { version: 1 };
  if (own(metadata, 'motionKeyframes')) {
    try { validateScopes(metadata.motionKeyframes); scopes = clone(metadata.motionKeyframes); }
    catch { /* Explicit repair discards invalid config, not unrelated metadata. */ }
  }
  if (value === undefined) delete scopes[device];
  else scopes[device] = value === null ? null : clone(value);
  if (DEVICES.some(key => own(scopes, key))) metadata.motionKeyframes = scopes;
  else delete metadata.motionKeyframes;
  return metadata;
}

export function motionAnimationFrames(timeline, baseline = {}) {
  validateMotionTimeline(timeline);
  const hasOpacity = timeline.frames.some(frame => frame.opacity !== 1);
  const hasTransform = timeline.frames.some(frame => frame.x !== 0 || frame.y !== 0 || frame.scale !== 1 || frame.rotate !== 0);
  const baseOpacity = number(baseline.opacity, 0, 1) ? baseline.opacity : 1;
  // Computed transform comes from the UA, never from persisted metadata. Only
  // accept computed 2D/3D matrices; individual CSS translate/rotate/scale remain
  // untouched and the animation is removed at rest.
  const baseTransform = typeof baseline.transform === 'string' && /^matrix(?:3d)?\([\d.,+eE\s-]+\)$/.test(baseline.transform) ? `${baseline.transform} ` : '';
  return timeline.frames.map(frame => {
    const out = { offset: frame.offset / 100 };
    if (hasOpacity) out.opacity = baseOpacity * frame.opacity;
    if (hasTransform) out.transform = `${baseTransform}translate(${frame.x}px, ${frame.y}px) rotate(${frame.rotate}deg) scale(${frame.scale})`;
    return out;
  });
}
const mediaQuery = element => element?.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
export function playMotionKeyframes(element, timeline) {
  if (!element?.isConnected || typeof element.animate !== 'function' || mediaQuery(element)?.matches) return null;
  try {
    const style = element.ownerDocument.defaultView.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    const frames = motionAnimationFrames(timeline, { opacity: Number(style.opacity), transform: style.transform });
    if (frames.every(frame => !own(frame, 'opacity') && !own(frame, 'transform'))) return null;
    const animation = element.animate(frames, { duration: timeline.duration, delay: timeline.delay,
      easing: timeline.easing, iterations: 1, direction: 'normal', fill: 'none' });
    return animation;
  } catch { return null; }
}

// Editor-only native WAAPI scrub. Percent is over the active timeline (the
// entrance delay is excluded). Seeking pauses playback; the same no-fill
// animation and baseline composition as Play are used, so 100% is static.
// Neither helper touches Page Model metadata or published runtime scheduling.
export function seekMotionKeyframeAnimation(animation, timeline, percent) {
  if (!animation || typeof animation.pause !== 'function' || !integer(percent, 0, 100)) return false;
  try {
    validateMotionTimeline(timeline);
    animation.pause();
    animation.currentTime = timeline.delay + timeline.duration * percent / 100;
    return true;
  } catch { return false; }
}
export function motionKeyframeProgress(animation, timeline) {
  if (!animation || typeof animation.currentTime !== 'number' || !Number.isFinite(animation.currentTime)) return 0;
  try {
    validateMotionTimeline(timeline);
    return Math.max(0, Math.min(100, Math.round((animation.currentTime - timeline.delay) / timeline.duration * 100)));
  } catch { return 0; }
}

// Mount only validated published/preview nodes. This is intentionally a one-shot
// entrance runtime, not a scroll-driven continuous timeline. A focus, reduced
// motion preference change, hidden document or cleanup cancels active motion.
// Reduced motion and missing WAAPI leave authored steady styles visible.
export function mountPublishedMotionKeyframes(root, page, device = 'desktop') {
  if (!root?.isConnected) return () => {};
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const media = mediaQuery(root);
  const active = new Map();
  const pending = new Map();
  let observer = null;
  let disposed = false;
  const cancel = element => {
    pending.delete(element); observer?.unobserve(element);
    const animation = active.get(element); active.delete(element);
    try { animation?.cancel(); } catch { /* already stopped */ }
  };
  const cancelAll = () => {
    for (const element of [...pending.keys(), ...active.keys()]) cancel(element);
  };
  const start = (element, timeline) => {
    pending.delete(element); observer?.unobserve(element);
    if (disposed || media?.matches || doc.hidden || element.contains(doc.activeElement) || !element.isConnected || element.closest('[hidden]')) return;
    const animation = playMotionKeyframes(element, timeline);
    if (!animation) return;
    active.set(element, animation);
    animation.finished.then(() => {
      if (active.get(element) !== animation) return;
      active.delete(element);
      // Do not retain finished animations or their effect values.
      try { animation.cancel(); } catch { /* no retained effect */ }
    }, () => { if (active.get(element) === animation) active.delete(element); });
  };
  const onFocus = event => {
    for (const element of [...active.keys(), ...pending.keys()]) if (element.contains(event.target)) cancel(element);
  };
  const onMedia = event => { if (event.matches) cancelAll(); };
  const onVisibility = () => { if (doc.hidden) cancelAll(); };
  media?.addEventListener?.('change', onMedia);
  root.addEventListener('focusin', onFocus);
  doc.addEventListener('visibilitychange', onVisibility);
  if (!media?.matches && !doc.hidden) {
    const canObserve = typeof win?.IntersectionObserver === 'function';
    if (canObserve) observer = new win.IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting && pending.has(entry.target)) start(entry.target, pending.get(entry.target));
    }, { threshold: 0 });
    let count = 0;
    for (const element of root.querySelectorAll('.visual-editor-node[data-node-id], .creator-node[data-node-id]')) {
      const id = element.dataset.nodeId;
      const node = own(page?.nodes || {}, id) ? page.nodes[id] : null;
      const { timeline } = resolveMotionKeyframes(node, device);
      if (!timeline || ++count > MOTION_KEYFRAME_LIMITS.maxNodes) continue;
      // Marker may also be emitted at initial HTML render, preventing the
      // legacy CSS preset and custom animation from playing simultaneously.
      element.dataset.motionKeyframes = '1';
      if (timeline.trigger === 'in-view' && observer) { pending.set(element, timeline); observer.observe(element); }
      else start(element, timeline);
    }
  }
  return () => {
    disposed = true; cancelAll(); observer?.disconnect();
    media?.removeEventListener?.('change', onMedia);
    root.removeEventListener('focusin', onFocus);
    doc.removeEventListener('visibilitychange', onVisibility);
  };
}
