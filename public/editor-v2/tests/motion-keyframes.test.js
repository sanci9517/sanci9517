import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultMotionKeyframes, neutralMotionFrame, validateMotionTimeline, validateMotionKeyframes, validatePageMotionKeyframes,
  patchMotionKeyframes, resolveMotionKeyframes, motionAnimationFrames, MOTION_KEYFRAME_LIMITS, playMotionKeyframes } from '../core/motion-keyframes.js';

const sampleNode = (id = 'n') => ({ id, type: 'heading', metadata: { contentVersion: 1 } });
const set = (node, device, value) => ({ ...node, metadata: patchMotionKeyframes(node, device, value) });

test('EDT-040 M2 strict finite timeline schema supports five typed tracks and keyframe offsets', () => {
  const timeline = defaultMotionKeyframes();
  timeline.frames.splice(1, 0, { offset: 45, opacity: .8, x: -20, y: 8, scale: .91, rotate: 8 });
  assert.equal(validateMotionTimeline(timeline), true);
  for (const edit of [
    value => value.trigger = 'scroll-script', value => value.easing = 'steps(10,end)',
    value => value.duration = 2001, value => value.duration = 119, value => value.delay = 1001,
    value => value.duration = '600', value => value.repeat = 2, value => value.frames[0].offset = 1,
    value => value.frames[1].offset = 0, value => value.frames[1].offset = 100,
    value => value.frames[2].offset = 99, value => value.frames[1].opacity = NaN,
    value => value.frames[1].scale = 2, value => value.frames[1].rotate = 16,
    value => value.frames[1].x = '12px;display:none', value => value.frames[1].y = -65,
    value => value.frames[2].opacity = .5, value => value.frames[2].x = 1,
    value => value.frames[0].transform = 'url(javascript:alert(1))', value => delete value.frames[1].rotate,
    value => delete value.frames[1], value => { value.frames = Array.from({length: 9}, (_, index) => neutralMotionFrame(index)); },
    value => Object.setPrototypeOf(value, {frames: []}), value => Object.defineProperty(value.frames, '1', { get: () => { throw new Error('must not read accessor'); } })
  ]) {
    const invalid = structuredClone(timeline); edit(invalid);
    assert.throws(() => validateMotionTimeline(invalid), /^Error: Kulcskockás animáció:/);
  }
});

test('EDT-040 M2 responsive inheritance, explicit off, reset, invalid config and metadata preservation', () => {
  const node = sampleNode(); const timeline = defaultMotionKeyframes();
  const desktop = set(node, 'desktop', timeline);
  assert.equal(node.metadata.motionKeyframes, undefined, 'pure patch does not change model in place');
  assert.equal(desktop.metadata.contentVersion, 1);
  assert.deepEqual(resolveMotionKeyframes(desktop, 'mobile'), { timeline, source: 'desktop', inherited: true });
  const tablet = set(desktop, 'tablet', { ...timeline, duration: 1200 });
  assert.equal(resolveMotionKeyframes(tablet, 'mobile').timeline.duration, 1200);
  const off = set(tablet, 'mobile', null);
  assert.deepEqual(resolveMotionKeyframes(off, 'mobile'), { timeline: null, source: 'mobile', inherited: false });
  const reset = set(off, 'mobile', undefined);
  assert.equal(resolveMotionKeyframes(reset, 'mobile').source, 'tablet');
  const onlyDesktop = set(reset, 'tablet', undefined);
  assert.equal(resolveMotionKeyframes(onlyDesktop, 'mobile').source, 'desktop');
  assert.deepEqual(set(onlyDesktop, 'desktop', undefined), node);
  const malformed = structuredClone(tablet); malformed.metadata.motionKeyframes.tablet.frames[0].x = '1px';
  assert.throws(() => validateMotionKeyframes(malformed), /Kulcskockás animáció/);
  assert.equal(resolveMotionKeyframes(malformed, 'mobile').timeline, null);
  assert.equal(resolveMotionKeyframes(malformed, 'desktop').timeline, null, 'invalid versioned config is static at every device');
  assert.deepEqual(set(malformed, 'mobile', undefined), node, 'explicit recovery keeps unrelated metadata');
  assert.throws(() => set({ ...node, type: 'root' }, 'desktop', timeline), /Kulcskockás animáció/);
  assert.throws(() => set(node, 'wide', timeline), /Kulcskockás animáció/);
  assert.throws(() => validateMotionKeyframes({ ...desktop, type: 'root' }), /Kulcskockás animáció/);
  assert.throws(() => validateMotionKeyframes({ ...node, metadata: { motionKeyframes: { version: 1, desktop: timeline, raw: 'bad' } } }), /Kulcskockás animáció/);
});

test('EDT-040 M2 tracks multiply authored opacity and append to authored transform; unused tracks omitted', () => {
  const timeline = defaultMotionKeyframes();
  const frames = motionAnimationFrames(timeline, { opacity: .5, transform: 'matrix(1, 0, 0, 1, 8, 2)' });
  assert.equal(frames[0].offset, 0);
  assert.equal(frames[0].opacity, .2);
  assert.equal(frames[0].transform, 'matrix(1, 0, 0, 1, 8, 2) translate(0px, 12px) rotate(0deg) scale(1)');
  assert.equal(frames[1].opacity, .5);
  assert.equal(frames[1].transform, 'matrix(1, 0, 0, 1, 8, 2) translate(0px, 0px) rotate(0deg) scale(1)');
  const opacityOnly = { ...timeline, frames: [{ ...neutralMotionFrame(0), opacity: .3 }, neutralMotionFrame(100)] };
  assert.deepEqual(motionAnimationFrames(opacityOnly), [{ offset: 0, opacity: .3 }, { offset: 1, opacity: 1 }]);
  const transformOnly = { ...timeline, frames: [{ ...neutralMotionFrame(0), x: 10 }, neutralMotionFrame(100)] };
  assert.equal(Object.hasOwn(motionAnimationFrames(transformOnly)[0], 'opacity'), false);
  assert.doesNotMatch(motionAnimationFrames(transformOnly, { transform: 'url(javascript:alert(1))' })[0].transform, /url/);
});

test('EDT-040 M2 aggregate cap accepts 64 custom-motion nodes and rejects 65, not inactive overrides', () => {
  const nodes = Object.fromEntries(Array.from({ length: MOTION_KEYFRAME_LIMITS.maxNodes }, (_, index) => {
    const id = `n${index}`; return [id, set(sampleNode(id), 'desktop', defaultMotionKeyframes())];
  }));
  nodes.off = set(sampleNode('off'), 'desktop', null);
  assert.doesNotThrow(() => validatePageMotionKeyframes({ nodes }));
  nodes.extra = set(sampleNode('extra'), 'mobile', defaultMotionKeyframes());
  assert.throws(() => validatePageMotionKeyframes({ nodes }), /64/);
});

test('EDT-040 M2 runtime passes explicit one-shot WAAPI options and leaves reduced-motion static', () => {
  let received, reduced = true;
  const animation = {};
  const element = { isConnected: true,
    ownerDocument: { defaultView: { matchMedia: () => ({ matches: reduced }), getComputedStyle: () => ({ opacity: '.5', transform: 'none' }) } },
    animate: (frames, options) => { received = { frames, options }; return animation; } };
  assert.equal(playMotionKeyframes(element, defaultMotionKeyframes()), null);
  assert.equal(received, undefined);
  reduced = false;
  assert.equal(playMotionKeyframes(element, defaultMotionKeyframes()), animation);
  assert.deepEqual(received.options, { duration: 600, delay: 0, easing: 'ease-out', iterations: 1, direction: 'normal', fill: 'none' });
  assert.equal(received.frames[0].opacity, .2);
});

test('EDT-040 M2 canonical model command is undoable, atomic, and honors locks', async () => {
  const { createDocument } = await import('../core/schema.js');
  const { createEditorState, activePage } = await import('../core/state.js');
  const { execute } = await import('../core/commands.js');
  const { assertValidEditorDocument } = await import('../core/validation.js');
  const state = createEditorState(createDocument());
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: activePage(state).rootId, name: 'Timeline' } });
  const nodeId = state.selection.primaryId, read = () => activePage(state).nodes[nodeId];
  const timeline = defaultMotionKeyframes();
  const send = (device, value) => execute(state, { type: 'motion.keyframes.set', payload: { nodeId, device, value } });
  const past = state.history.past.length;
  send('desktop', timeline);
  assert.equal(state.history.past.length, past + 1);
  assert.deepEqual(resolveMotionKeyframes(read(), 'mobile').timeline, timeline);
  execute(state, { type: 'history.undo' });
  assert.equal(resolveMotionKeyframes(read(), 'desktop').timeline, null);
  execute(state, { type: 'history.redo' });
  assert.deepEqual(resolveMotionKeyframes(read(), 'desktop').timeline, timeline);
  const before = structuredClone(state.document), length = state.history.past.length;
  assert.throws(() => send('desktop', { ...timeline, duration: 10000 }), /Kulcskockás animáció/);
  assert.deepEqual(state.document, before);
  assert.equal(state.history.past.length, length);
  send('mobile', null);
  assert.equal(resolveMotionKeyframes(read(), 'mobile').timeline, null);
  send('mobile', undefined);
  assert.equal(resolveMotionKeyframes(read(), 'mobile').inherited, true);
  assert.doesNotThrow(() => assertValidEditorDocument(state.document));
  const forged = structuredClone(state.document);
  forged.pages[forged.activePageId].nodes[nodeId].metadata.motionKeyframes.desktop.frames[0].opacity = 7;
  assert.throws(() => assertValidEditorDocument(forged), /Kulcskockás animáció/);
  execute(state, { type: 'element.lock.set', payload: { nodeId, locked: true } });
  assert.throws(() => send('desktop', null));
  assert.deepEqual(resolveMotionKeyframes(read(), 'desktop').timeline, timeline);
});

test('EDT-040 M2 targeted frame insert, duplicate, reorder and removal preserve endpoint anchors and typed bounds', async () => {
  const { canEditMotionFrame, editMotionFrame } = await import('../core/motion-keyframes.js');
  const original = defaultMotionKeyframes(), before = structuredClone(original);
  assert.equal(canEditMotionFrame(original, 'earlier', 0), false);
  assert.equal(canEditMotionFrame(original, 'remove', 1), false);
  assert.equal(canEditMotionFrame(original, 'duplicate-after', 1), false);
  for (const index of [-1, 0.5, 2, undefined]) assert.equal(editMotionFrame(original, 'insert-after', index), null);
  let result = editMotionFrame(original, 'insert-after', 0);
  assert.deepEqual(result, { timeline: { ...original, frames: [original.frames[0], { offset: 50, opacity: .7, x: 0, y: 6, scale: 1, rotate: 0 }, original.frames[1]] }, index: 1 });
  result.timeline.frames[1].x = 12;
  result = editMotionFrame(result.timeline, 'duplicate-after', 1);
  assert.equal(result.timeline.frames[2].offset, 75);
  assert.equal(result.timeline.frames[2].x, 12);
  result.timeline.frames[2].x = -15;
  result = editMotionFrame(result.timeline, 'earlier', 2);
  assert.equal(result.index, 1);
  assert.deepEqual(result.timeline.frames.map(frame => [frame.offset, frame.x]), [[0, 0], [50, -15], [75, 12], [100, 0]]);
  result = editMotionFrame(result.timeline, 'later', 1);
  assert.deepEqual(result.timeline.frames.map(frame => [frame.offset, frame.x]), [[0, 0], [50, 12], [75, -15], [100, 0]]);
  result = editMotionFrame(result.timeline, 'remove', 1);
  assert.deepEqual(result.timeline.frames.map(frame => frame.offset), [0, 75, 100]);
  assert.deepEqual(original, before, 'all structure operations are pure');
  const cramped = { ...original, frames: [original.frames[0], neutralMotionFrame(1), original.frames[1]] };
  assert.equal(editMotionFrame(cramped, 'duplicate-after', 0), null, 'no integer offset is available in a one-percent interval');
  const full = { ...original, frames: Array.from({ length: 8 }, (_, index) => neutralMotionFrame(index === 7 ? 100 : index * 10)) };
  assert.equal(editMotionFrame(full, 'insert-largest'), null);
  assert.equal(editMotionFrame(full, 'insert-after', 5), null);
  assert.equal(editMotionFrame(full, 'duplicate-after', 1), null);
  assert.equal(validateMotionTimeline(editMotionFrame(full, 'remove', 3).timeline), true);
  assert.equal(canEditMotionFrame({ ...original, duration: 100 }, 'insert-after', 0), false);
});

test('EDT-040 M2 scrub uses native paused time over the validated active interval and never mutates timeline data', async () => {
  const { motionKeyframeProgress, seekMotionKeyframeAnimation } = await import('../core/motion-keyframes.js');
  const timeline = { ...defaultMotionKeyframes(), duration: 1800, delay: 500 };
  const before = structuredClone(timeline), animation = { currentTime: 0, pauseCount: 0, pause() { this.pauseCount++; } };
  assert.equal(motionKeyframeProgress(animation, timeline), 0);
  assert.equal(seekMotionKeyframeAnimation(animation, timeline, 35), true);
  assert.equal(animation.currentTime, 1130);
  assert.equal(animation.pauseCount, 1);
  assert.equal(motionKeyframeProgress(animation, timeline), 35);
  assert.equal(seekMotionKeyframeAnimation(animation, timeline, 0), true);
  assert.equal(animation.currentTime, 500);
  assert.equal(seekMotionKeyframeAnimation(animation, timeline, 100), true);
  assert.equal(animation.currentTime, 2300);
  assert.equal(motionKeyframeProgress(animation, timeline), 100);
  for (const percent of [NaN, -1, 110, '50', 9.5, Infinity, null]) assert.equal(seekMotionKeyframeAnimation(animation, timeline, percent), false);
  assert.equal(seekMotionKeyframeAnimation(animation, { ...timeline, duration: 9999 }, 50), false);
  assert.equal(animation.pauseCount, 3, 'invalid seeks never call into native animation');
  assert.deepEqual(timeline, before);
  animation.currentTime = 5000;
  assert.equal(motionKeyframeProgress(animation, timeline), 100);
  animation.currentTime = 300;
  assert.equal(motionKeyframeProgress(animation, timeline), 0);
  animation.currentTime = NaN;
  assert.equal(motionKeyframeProgress(animation, timeline), 0);
});
