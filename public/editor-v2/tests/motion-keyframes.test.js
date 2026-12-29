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

const scrollTimeline = () => ({ ...defaultMotionKeyframes(), trigger:'scroll-progress', scrollRange:{start:90,end:20}, duration:1000, easing:'linear' });

test('EDT-040 scroll-progress schema is strict, detached and compatible with existing responsive timelines', async () => {
  const {editMotionFrame,seekMotionKeyframeAnimation,motionScrollProgress}=await import('../core/motion-keyframes.js');
  const timeline=scrollTimeline(), before=structuredClone(timeline),node=set(sampleNode(),'desktop',timeline);
  assert.equal(validateMotionTimeline(timeline),true);
  assert.deepEqual(resolveMotionKeyframes(node,'mobile').timeline,timeline);
  assert.equal(resolveMotionKeyframes(set(node,'mobile',null),'mobile').timeline,null);
  assert.deepEqual(resolveMotionKeyframes(set(set(node,'mobile',null),'mobile',undefined),'mobile').timeline,timeline);
  assert.notEqual(node.metadata.motionKeyframes.desktop.scrollRange,timeline.scrollRange);
  const added=editMotionFrame(timeline,'insert-after',0);
  assert.deepEqual(added.timeline.scrollRange,timeline.scrollRange);
  assert.notEqual(added.timeline.scrollRange,timeline.scrollRange);
  const animation={currentTime:null,pause(){this.paused=true;}};
  assert.equal(seekMotionKeyframeAnimation(animation,timeline,50),true);
  assert.equal(animation.currentTime,500);
  assert.equal(animation.paused,true);
  assert.deepEqual(timeline,before);
  for(const mutate of [
    t=>delete t.scrollRange,t=>t.delay=1,t=>t.scrollRange={start:10,end:20},
    t=>t.scrollRange={start:30,end:21},t=>t.scrollRange={start:101,end:20},
    t=>t.scrollRange={start:90,end:-1},t=>t.scrollRange={start:90.5,end:20},
    t=>t.scrollRange={start:'90',end:20},t=>t.scrollRange.extra=0,
    t=>Object.defineProperty(t.scrollRange,'start',{get(){throw Error('accessor executed');}}),
    t=>t.frames[0].opacity=.249,t=>t.trigger='on-load'
  ]) {
    const bad=structuredClone(timeline);mutate(bad);
    assert.throws(()=>validateMotionTimeline(bad),/^Error: Kulcskockás animáció:/);
  }
  const legacy=defaultMotionKeyframes();legacy.frames[0].opacity=0;
  assert.equal(validateMotionTimeline(legacy),true);
  const range=timeline.scrollRange;
  assert.equal(motionScrollProgress(900,1000,range),0);
  assert.equal(motionScrollProgress(550,1000,range),.5);
  assert.equal(motionScrollProgress(200,1000,range),1);
  assert.equal(motionScrollProgress(550,1000,range),.5);
  assert.equal(motionScrollProgress(275,500,range),.5);
  assert.equal(motionScrollProgress(901,1000,range),null);
  assert.equal(motionScrollProgress(199,1000,range),null);
  assert.equal(motionScrollProgress(0,0,range),null);
  assert.equal(motionScrollProgress(10,100,{start:20,end:20}),null);
});

class MotionSurface {
  constructor(){this.listeners=new Map();}
  addEventListener(name,fn){if(!this.listeners.has(name))this.listeners.set(name,new Set());this.listeners.get(name).add(fn);}
  removeEventListener(name,fn){this.listeners.get(name)?.delete(fn);}
  fire(name,event={}){for(const fn of this.listeners.get(name)||[])fn(event);}
  count(){return Array.from(this.listeners.values()).reduce((sum,list)=>sum+list.size,0);}
}
function scrollFixture() {
  const queue=new Map(),win=new MotionSurface(),media=new MotionSurface(),doc=new MotionSurface();
  let next=0,resize;
  Object.assign(win,{innerHeight:1000,innerWidth:1000,matchMedia:()=>media,getComputedStyle:node=>node.style,
    requestAnimationFrame:fn=>{queue.set(++next,fn);return next;},cancelAnimationFrame:id=>queue.delete(id),
    ResizeObserver:class{constructor(fn){resize=this;this.fn=fn;this.observed=[];}observe(el){this.observed.push(el);}disconnect(){this.closed=true;}}});
  media.matches=false;
  Object.assign(doc,{defaultView:win,hidden:false,activeElement:null});
  const make=(parent,top=0,height=100,width=1000)=>{
    const el=new MotionSurface();
    Object.assign(el,{ownerDocument:doc,isConnected:true,parentElement:parent,offsetParent:parent,offsetTop:top,offsetLeft:0,offsetWidth:width,offsetHeight:height,
      clientHeight:height,clientWidth:width,clientTop:0,clientLeft:0,scrollTop:0,scrollLeft:0,dataset:{},
      style:{display:'block',position:'static',visibility:'visible',overflowX:'visible',overflowY:'visible',opacity:'.6',transform:'matrix(1, 0, 0, 1, 12, 0)'},
      getBoundingClientRect(){throw Error('transformed viewport rect must not be sampled');},
      contains(child){for(let x=child;x;x=x.parentElement)if(x===el)return true;return false;},
      closest(){for(let x=el;x;x=x.parentElement)if(x.hidden)return x;return null;}});
    return el;
  };
  const html=make(null,0,3000),body=make(html,0,3000),root=make(body,0,3000),node=make(root,1200,100,200);
  html.clientHeight=1000;html.clientWidth=1000;
  Object.assign(doc,{documentElement:html,body,scrollingElement:html});
  node.dataset.nodeId='n';root.querySelectorAll=()=>[node];
  const animations=[];
  node.animate=(frames,options)=>{const a={frames,options,currentTime:null,paused:0,canceled:0,pause(){this.paused++},cancel(){this.canceled++},finished:new Promise(()=>{})};
    animations.push(a);return a;};
  const page={nodes:{n:set(sampleNode(),'desktop',scrollTimeline())}};
  const flush=()=>{const work=[...queue.values()];queue.clear();work.forEach(fn=>fn());};
  const scroll=y=>{html.scrollTop=y;win.fire('scroll');};
  const reduce=matches=>{media.matches=matches;media.fire('change',{matches});};
  return {queue,win,media,doc,html,body,root,node,animations,page,flush,scroll,reduce,make,get resize(){return resize;}};
}

test('EDT-040 scroll-progress viewport runtime coalesces events and reverses native paused effects without state writes',async()=>{
  const {mountPublishedMotionKeyframes}=await import('../core/motion-keyframes.js');
  const f=scrollFixture(),other=scrollFixture(),before=structuredClone(f.page);
  const cleanup=mountPublishedMotionKeyframes(f.root,f.page),otherCleanup=mountPublishedMotionKeyframes(other.root,other.page);
  assert.equal(f.queue.size,1);f.flush();other.flush();
  assert.equal(f.animations.length,0);
  f.scroll(650);f.win.fire('resize');f.win.fire('scroll');f.resize.fn();
  assert.equal(f.queue.size,1,'scroll/resize/resize observer share one frame');
  f.flush();const a=f.animations[0];
  assert.equal(a.currentTime,500);assert.equal(a.paused,1);
  assert.equal(a.options.fill,'none');assert.equal(a.options.delay,0);
  assert.equal(other.animations.length,0,'independent page root not affected');
  assert.match(a.frames[0].transform,/matrix\(1, 0, 0, 1, 12, 0\)/);
  f.scroll(475);f.flush();assert.equal(a.currentTime,250);
  f.scroll(825);f.flush();assert.equal(a.currentTime,750);
  assert.equal(f.animations.length,1);
  f.scroll(1000);f.flush();assert.equal(a.canceled,1,'neutral end removes effect');
  f.scroll(650);f.flush();assert.equal(f.animations.length,2,'reverse entry recreates effect');
  f.doc.activeElement=f.node;f.root.fire('focusin',{target:f.node});
  assert.equal(f.animations[1].canceled,1);
  f.scroll(675);f.flush();assert.equal(f.animations.length,2);
  f.doc.activeElement=null;f.root.fire('focusout');f.flush();assert.equal(f.animations.length,3);
  f.reduce(true);assert.equal(f.animations[2].canceled,1);
  f.scroll(700);assert.equal(f.queue.size,0);
  f.reduce(false);f.flush();assert.equal(f.animations.length,4);
  f.doc.hidden=true;f.doc.fire('visibilitychange');assert.equal(f.animations[3].canceled,1);
  f.scroll(650);assert.equal(f.queue.size,0);
  f.doc.hidden=false;f.doc.fire('visibilitychange');f.flush();assert.equal(f.animations.length,5);
  f.win.fire('pagehide');assert.equal(f.animations[4].canceled,1);
  f.scroll(600);assert.equal(f.queue.size,0);
  f.win.fire('pageshow');f.flush();assert.equal(f.animations.length,6);
  f.scroll(0);assert.equal(f.queue.size,1);cleanup();cleanup();
  assert.equal(f.animations[5].canceled,1);assert.equal(f.queue.size,0);
  assert.equal(f.win.count()+f.root.count()+f.doc.count()+f.media.count(),0);assert.equal(f.resize.closed,true);
  f.scroll(650);f.flush();assert.equal(f.animations.length,6);
  assert.deepEqual(f.page,before);otherCleanup();
});

test('EDT-040 scroll-progress layout anchor handles nested scrolling, clipping, static fallback and explicit responsive off',async()=>{
  const {measureMotionScrollAnchor,mountPublishedMotionKeyframes}=await import('../core/motion-keyframes.js');
  const f=scrollFixture(),container=f.make(f.root,400,300,300);
  container.style.overflowY='auto';container.scrollTop=500;
  Object.assign(f.node,{parentElement:container,offsetParent:container,offsetTop:650});
  assert.deepEqual(measureMotionScrollAnchor(f.node,f.doc,f.win),{top:550,viewportHeight:1000});
  container.scrollTop=200;
  assert.equal(measureMotionScrollAnchor(f.node,f.doc,f.win),null,'clipped child is static');
  container.scrollTop=500;container.style.position='sticky';
  assert.equal(measureMotionScrollAnchor(f.node,f.doc,f.win),null);
  container.style.position='static';f.node.hidden=true;
  assert.equal(measureMotionScrollAnchor(f.node,f.doc,f.win),null);
  f.node.hidden=false;delete f.node.animate;
  const cleanup=mountPublishedMotionKeyframes(f.root,f.page);f.flush();
  assert.equal(f.animations.length,0,'without WAAPI content stays static');cleanup();
  const off=scrollFixture();off.page.nodes.n=set(off.page.nodes.n,'mobile',null);
  const stop=mountPublishedMotionKeyframes(off.root,off.page,'mobile');off.scroll(650);off.flush();
  assert.equal(off.animations.length,0);assert.equal(off.queue.size,0);stop();
  const reduced=scrollFixture();reduced.reduce(true);reduced.scroll(650);
  const stopReduced=mountPublishedMotionKeyframes(reduced.root,reduced.page);reduced.flush();
  assert.equal(reduced.animations.length,0);reduced.reduce(false);reduced.flush();assert.equal(reduced.animations.length,1);stopReduced();
});

test('EDT-040 custom cubic Bézier is strictly typed, composable with triggers, and uses the same native bounded easing', async()=>{
  const {motionTimelineEasing,MOTION_CURVE_DEFAULTS}=await import('../core/motion-keyframes.js');
  const curve={x1:.25,y1:.05,x2:.75,y2:.95};
  const timeline={...defaultMotionKeyframes(),trigger:'in-view-replay',easing:'custom',curve};
  assert.equal(validateMotionTimeline(timeline),true);
  assert.equal(motionTimelineEasing(timeline),'cubic-bezier(0.25,0.05,0.75,0.95)');
  assert.equal(motionTimelineEasing(defaultMotionKeyframes()),'ease-out');
  assert.doesNotThrow(()=>validateMotionTimeline({...scrollTimeline(),easing:'custom',curve:MOTION_CURVE_DEFAULTS}));
  const f=scrollFixture(),node=set(sampleNode(),'desktop',timeline),stored=node.metadata.motionKeyframes.desktop;
  assert.notEqual(stored.curve,curve);assert.deepEqual(resolveMotionKeyframes(node,'mobile').timeline,timeline);
  const animation=playMotionKeyframes(f.node,stored);
  assert.equal(animation.options.easing,'cubic-bezier(0.25,0.05,0.75,0.95)');
  assert.equal(animation.options.iterations,1);assert.equal(animation.options.fill,'none');
  for(const unsafe of [
    t=>delete t.curve,t=>t.curve.extra='raw',t=>t.curve.x1=-.1,t=>t.curve.y1=1.1,t=>t.curve.y2=-.001,
    t=>t.curve.x2=Infinity,t=>t.curve.x2='0.5);display:none',t=>t.easing='linear',t=>t.curve=null,
    t=>Object.defineProperty(t.curve,'x1',{get(){throw Error('accessor executed');}}),
    t=>Object.defineProperty(t,'easing',{get(){throw Error('accessor executed');}}),
    t=>t.easing='cubic-bezier(0.25,0.05,0.75,0.95)',t=>t.replayCount=100
  ]){
    const bad=structuredClone(timeline);unsafe(bad);
    assert.throws(()=>validateMotionTimeline(bad),/^Error: Kulcskockás animáció:/);
    assert.equal(playMotionKeyframes(f.node,bad),null);
  }
  assert.equal(f.animations.length,1);
  const mixed=set(node,'mobile',{...defaultMotionKeyframes(),duration:900});
  assert.equal(motionTimelineEasing(resolveMotionKeyframes(mixed,'mobile').timeline),'ease-out');
  assert.equal(motionTimelineEasing(resolveMotionKeyframes(mixed,'desktop').timeline),'cubic-bezier(0.25,0.05,0.75,0.95)');
});

function replayFixture({observer=true}={}){
  const f=scrollFixture();let instance;
  if(observer)f.win.IntersectionObserver=class{
    constructor(fn,options){instance=this;this.fn=fn;this.options=options;this.targets=new Set();}
    observe(node){this.targets.add(node);}
    unobserve(node){this.targets.delete(node);}
    disconnect(){this.targets.clear();this.disconnected=true;}
  };
  const timeline={...defaultMotionKeyframes(),trigger:'in-view-replay',duration:1200,easing:'custom',curve:{x1:0,y1:0,x2:1,y2:1}};
  f.page.nodes.n=set(sampleNode(),'desktop',timeline);
  return {...f,notify:(inside,time)=>instance.fn([{target:f.node,isIntersecting:inside,time}]),get observer(){return instance;}};
}

test('EDT-040 native viewport replay only starts on entry, caps and cools repeated starts, cancels offscreen/focus/visibility, and leaves no state',async()=>{
  const {mountPublishedMotionKeyframes,MOTION_REPLAY_LIMITS}=await import('../core/motion-keyframes.js');
  const f=replayFixture(),other=replayFixture(),before=structuredClone(f.page);
  const stop=mountPublishedMotionKeyframes(f.root,f.page),otherStop=mountPublishedMotionKeyframes(other.root,other.page);
  assert.equal(f.observer.targets.has(f.node),true);assert.equal(f.animations.length,0);
  f.notify(false,0);f.notify(true,20);f.notify(true,40);
  assert.equal(f.animations.length,1,'duplicate observer notifications do not replay');
  assert.equal(f.animations[0].options.easing,'cubic-bezier(0,0,1,1)');
  assert.equal(other.animations.length,0,'same logical ID in another root is isolated');
  f.notify(false,300);assert.equal(f.animations[0].canceled,1,'exit cancels pending or active playback');
  f.notify(true,400);assert.equal(f.animations.length,1,'rapid repeated scroll cannot start another effect');
  f.notify(false,2100);f.notify(true,2200);assert.equal(f.animations.length,2);
  f.doc.activeElement=f.node;f.root.fire('focusin',{target:f.node});assert.equal(f.animations[1].canceled,1);
  f.doc.activeElement=null;f.notify(true,4300);assert.equal(f.animations.length,2,'focus release while visible does not replay');
  f.notify(false,4350);f.notify(true,4400);assert.equal(f.animations.length,3);
  f.reduce(true);assert.equal(f.animations[2].canceled,1);
  f.notify(false,6500);f.notify(true,6600);assert.equal(f.animations.length,3);
  f.reduce(false);f.notify(true,6800);assert.equal(f.animations.length,3,'motion preference recovery is not a crossing');
  f.notify(false,7000);f.notify(true,7100);assert.equal(f.animations.length,MOTION_REPLAY_LIMITS.maxStarts);
  f.doc.hidden=true;f.doc.fire('visibilitychange');assert.equal(f.animations[3].canceled,1);
  f.doc.hidden=false;f.doc.fire('visibilitychange');
  f.notify(false,10000);f.notify(true,11000);assert.equal(f.animations.length,MOTION_REPLAY_LIMITS.maxStarts,'a page mount never autoplays indefinitely');
  assert.equal(f.queue.size,0,'replay uses native observer, no animation frame polling');
  stop();stop();assert.equal(f.observer.disconnected,true);assert.equal(f.win.count()+f.root.count()+f.doc.count()+f.media.count(),0);
  f.notify(true,99999);assert.equal(f.animations.length,MOTION_REPLAY_LIMITS.maxStarts);
  assert.deepEqual(f.page,before);otherStop();
});

test('EDT-040 viewport replay has static fallback without native observer, before preference recovery, and across page visibility suspension',async()=>{
  const {mountPublishedMotionKeyframes}=await import('../core/motion-keyframes.js');
  const no=replayFixture({observer:false});const stop=mountPublishedMotionKeyframes(no.root,no.page);
  assert.equal(no.animations.length,0);assert.equal(no.queue.size,0);stop();
  const f=replayFixture();f.reduce(true);const cleanup=mountPublishedMotionKeyframes(f.root,f.page);
  f.notify(true,10);f.reduce(false);f.notify(true,100);assert.equal(f.animations.length,0);
  f.notify(false,150);f.notify(true,200);assert.equal(f.animations.length,1);
  f.win.fire('pagehide');assert.equal(f.animations[0].canceled,1);
  f.notify(false,3000);f.notify(true,3100);f.win.fire('pageshow');f.notify(true,3200);assert.equal(f.animations.length,1);
  f.notify(false,4000);f.notify(true,4100);assert.equal(f.animations.length,2);
  cleanup();assert.equal(f.animations[1].canceled,1);
});

test('EDT-040 custom curve Inspector controls show a visual curve, keep edits local, validate on Apply and drop disabled fields',async t=>{
  const {renderMotionKeyframesInspector}=await import('../ui/motion-keyframes.js');
  class Surface{
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.classList={toggle(){}};this.value='';this.textContent='';}
    get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
    get firstElementChild(){return this.children[0]||null;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    setAttribute(key,value){this.attrs[key]=String(value);}
  }
  const prior=globalThis.document;globalThis.document={createElement:tag=>new Surface(tag),createElementNS:(ns,tag)=>new Surface(tag)};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  const patches=[],node=sampleNode(),panel=renderMotionKeyframesInspector(node,'desktop',{onSet:value=>patches.push(value)});
  const walk=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const child of el.children)walk(child,fn,out);return out;};
  const one=(key,value)=>walk(panel,e=>e.dataset[key]===value)[0],field=key=>one('motionKeyframeField',key),action=key=>one('motionKeyframesAction',key);
  action('new').onclick();
  const curvePanel=one('motionCurvePanel','1'),graph=one('motionCurveGraph','1'),trigger=field('trigger'),easing=field('easing');
  const curvePath=graph.children[3];
  assert.equal(curvePanel.hidden,true);assert.equal(field('curveX1').disabled,true);
  easing.value='custom';easing.onchange();assert.equal(curvePanel.hidden,false);assert.equal(field('curveX1').disabled,false);
  trigger.value='in-view-replay';trigger.onchange();assert.equal(one('motionReplayHelp','1').hidden,false);
  field('curveX1').value='0.5';easing.onchange();assert.match(curvePath.attrs.d,/C 60 10/);assert.equal(graph.attrs['aria-hidden'],'true');
  field('curveY1').value='2';easing.onchange();assert.equal(curvePath.attrs.visibility,'hidden');
  action('apply').onclick();assert.equal(patches.length,0);assert.match(one('motionKeyframesStatus','1').textContent,/Bézier/);
  field('curveY1').value='0.25';easing.onchange();assert.equal(curvePath.attrs.visibility,'visible');
  assert.equal(patches.length,0,'input graph/selection edits are local');action('apply').onclick();
  assert.equal(patches.length,1);assert.equal(patches[0].trigger,'in-view-replay');assert.deepEqual(patches[0].curve,{x1:.5,y1:.25,x2:.36,y2:1});
  assert.equal(node.metadata.motionKeyframes,undefined);
  easing.value='linear';easing.onchange();assert.equal(curvePanel.hidden,true);
  action('apply').onclick();assert.equal(patches.length,2);assert.equal(Object.hasOwn(patches[1],'curve'),false);
  assert.equal(patches[1].easing,'linear');
  field('iterations').value='3';field('direction').value='alternate';field('duration').value='500';
  field('segmentEasing').value='custom';field('segmentEasing').onchange();
  assert.equal(one('motionSegmentCurvePanel','1').hidden,false);
  field('segmentCurveY1').value='2';field('segmentEasing').onchange();
  action('apply').onclick();assert.equal(patches.length,2);assert.match(one('motionKeyframesStatus','1').textContent,/szegmensgörbe/);
  field('segmentCurveY1').value='0.25';field('segmentEasing').onchange();action('apply').onclick();
  assert.equal(patches.length,3);assert.deepEqual(patches[2].playback,{iterations:3,direction:'alternate'});
  assert.deepEqual(patches[2].frames[0].segment,{easing:'custom',curve:{x1:.22,y1:.25,x2:.36,y2:1}});
  field('duration').value='1000';field('segmentEasing').onchange();action('apply').onclick();assert.equal(patches.length,3);
  assert.match(one('motionKeyframesStatus','1').textContent,/2000 ms/);
  field('trigger').value='scroll-progress';field('trigger').onchange();assert.equal(field('iterations').disabled,true);
  action('apply').onclick();assert.equal(patches.length,4);assert.equal(Object.hasOwn(patches[3],'playback'),false);
  assert.deepEqual(patches[3].frames[0].segment,patches[2].frames[0].segment);
  field('segmentEasing').value='inherit';field('segmentEasing').onchange();action('apply').onclick();
  assert.equal(patches.length,5);assert.equal(Object.hasOwn(patches[4].frames[0],'segment'),false);
});

test('EDT-040 M2 typed outgoing segment curves and finite native repeat preserve legacy timing and reject unsafe data',async()=>{
  const {motionTimelineEasing,motionActiveDuration,motionTimelineMarkers,editMotionFrame}=await import('../core/motion-keyframes.js');
  const custom={easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}};
  const timeline={...defaultMotionKeyframes(),duration:400,delay:100,playback:{iterations:3,direction:'alternate'},
    frames:[{...defaultMotionKeyframes().frames[0],segment:custom},{...neutralMotionFrame(25),x:20},neutralMotionFrame(100)]};
  const before=structuredClone(timeline),node=set(sampleNode(),'desktop',timeline),f=scrollFixture();
  assert.equal(validateMotionTimeline(timeline),true);
  assert.notEqual(node.metadata.motionKeyframes.desktop.frames[0].segment.curve,custom.curve);
  assert.notEqual(node.metadata.motionKeyframes.desktop.playback,timeline.playback);
  assert.deepEqual(resolveMotionKeyframes(node,'mobile').timeline,timeline);
  assert.equal(resolveMotionKeyframes(set(node,'mobile',null),'mobile').timeline,null);
  assert.equal(motionTimelineEasing(defaultMotionKeyframes()),'ease-out');
  assert.equal(motionTimelineEasing(timeline),'linear');
  assert.equal(motionActiveDuration(timeline),1200);
  const a=playMotionKeyframes(f.node,timeline);
  assert.deepEqual(a.options,{duration:400,delay:100,iterations:3,direction:'alternate',easing:'linear',fill:'none'});
  assert.deepEqual(a.frames.map(frame=>frame.easing),['cubic-bezier(0.25,0.05,0.75,0.95)','ease-out',undefined]);
  assert.deepEqual(motionTimelineMarkers(timeline).map(({offset,time,iteration})=>[offset,time,iteration]),
    [[0,100,1],[25,200,1],[100,500,2],[25,800,2],[0,900,3],[25,1000,3],[100,1300,3]]);
  const inserted=editMotionFrame(timeline,'insert-after',0);
  assert.deepEqual(inserted.timeline.frames[1].segment,custom);
  assert.notEqual(inserted.timeline.frames[0].segment.curve,inserted.timeline.frames[1].segment.curve);
  assert.deepEqual(timeline,before);
  for(const unsafe of [
    t=>t.frames[0].segment.easing='steps(5)',t=>delete t.frames[0].segment.curve,t=>t.frames[0].segment.curve.x2=1.5,
    t=>t.frames[0].segment.extra=true,t=>t.frames.at(-1).segment={easing:'linear'},
    t=>t.frames[0].segment={easing:'linear',curve:custom.curve},
    t=>Object.defineProperty(t.frames[0].segment,'easing',{get(){throw Error('accessor executed');}}),
    t=>Object.defineProperty(t.playback,'iterations',{get(){throw Error('accessor executed');}}),
    t=>t.playback.iterations=0,t=>t.playback.iterations=5,t=>t.playback.iterations=1.5,t=>t.playback.iterations='3',
    t=>t.playback.direction='backwards',t=>t.playback.extra='raw',t=>t.duration=800,t=>t.playback.iterations=2,
    t=>t.playback.direction='reverse',t=>{t.trigger='scroll-progress';t.delay=0;t.scrollRange={start:90,end:20}},
    t=>t.repeat='Infinity',t=>t.frames[0].segment=null
  ]){
    const bad=structuredClone(timeline);unsafe(bad);
    assert.throws(()=>validateMotionTimeline(bad),/^Error: Kulcskockás animáció:/);
    assert.equal(playMotionKeyframes(f.node,bad),null);
  }
  assert.equal(f.animations.length,1);
  f.reduce(true);assert.equal(playMotionKeyframes(f.node,timeline),null);
  const neutral={...timeline,frames:[neutralMotionFrame(0),{...neutralMotionFrame(25),opacity:.65},neutralMotionFrame(100)]};
  for(const direction of ['normal','reverse','alternate','alternate-reverse'])assert.equal(validateMotionTimeline({...neutral,playback:{iterations:2,direction}}),true);
  const legacy={...neutral,playback:{iterations:1,direction:'normal'},easing:'ease-in'};
  assert.ok(motionTimelineMarkers(legacy)[1].time>legacy.delay+legacy.duration*.25);
  legacy.easing='ease-out';assert.ok(motionTimelineMarkers(legacy)[1].time<legacy.delay+legacy.duration*.25);
  legacy.easing='custom';legacy.curve={x1:0,y1:0,x2:1,y2:1};assert.ok(Math.abs(motionTimelineMarkers(legacy)[1].time-200)<.00001);
});

test('EDT-040 M2 finite repeats use total active scrub duration and total cooldown with pagehide cleanup',async()=>{
  const {motionKeyframeProgress,seekMotionKeyframeAnimation,mountPublishedMotionKeyframes}=await import('../core/motion-keyframes.js');
  const timeline={...defaultMotionKeyframes(),duration:400,delay:150,playback:{iterations:3,direction:'alternate'}};
  const a={currentTime:0,pause(){this.paused=true}};
  assert.equal(seekMotionKeyframeAnimation(a,timeline,50),true);
  assert.equal(a.currentTime,750);assert.equal(motionKeyframeProgress(a,timeline),50);
  assert.equal(seekMotionKeyframeAnimation(a,timeline,100),true);assert.equal(a.currentTime,1350);
  const f=replayFixture(),value={...timeline,trigger:'in-view-replay',duration:600,delay:1000};
  f.page.nodes.n=set(sampleNode(),'desktop',value);
  const before=structuredClone(f.page),stop=mountPublishedMotionKeyframes(f.root,f.page);
  f.notify(false,0);f.notify(true,20);assert.equal(f.animations.length,1);
  f.notify(false,40);f.notify(true,2300);assert.equal(f.animations.length,1,'cooldown includes all iterations and delay');
  f.notify(false,2500);f.notify(true,2900);assert.equal(f.animations.length,2);
  f.win.fire('pagehide');assert.equal(f.animations[1].canceled,1);stop();assert.deepEqual(f.page,before);
  const o=scrollFixture();o.page.nodes.n=set(sampleNode(),'desktop',timeline);
  const close=mountPublishedMotionKeyframes(o.root,o.page);
  assert.equal(o.animations.length,1);o.win.fire('pagehide');assert.equal(o.animations[0].canceled,1);
  o.win.fire('pageshow');assert.equal(o.animations.length,1,'on-load is not restarted on bfcache restore');close();
  assert.equal(o.win.count()+o.root.count()+o.doc.count()+o.media.count(),0);
});

test('EDT-040 exact visual retiming preserves anchored order, tracks and curves, responsive inheritance and one atomic undo',async()=>{
  const {motionFrameOffsetBounds,retimeMotionFrame,motionAnimationFrames,motionTimelineMarkers}=await import('../core/motion-keyframes.js');
  const {createEditorState,activePage}=await import('../core/state.js');
  const {execute}=await import('../core/commands.js');
  const value={...defaultMotionKeyframes(),duration:500,delay:150,playback:{iterations:3,direction:'alternate'},
    frames:[defaultMotionKeyframes().frames[0],{...neutralMotionFrame(20),x:16,segment:{easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}}},{...neutralMotionFrame(60),opacity:.8},neutralMotionFrame(100)]};
  const before=structuredClone(value);
  assert.deepEqual(motionFrameOffsetBounds(value,1),{min:1,max:59});
  assert.deepEqual(motionFrameOffsetBounds(value,2),{min:21,max:99});
  for(const index of [0,3,-1,1.5,undefined])assert.equal(motionFrameOffsetBounds(value,index),null);
  for(const unsafe of [0,60,100,-1,NaN,Infinity,'35',35.5])assert.equal(retimeMotionFrame(value,1,unsafe),null);
  const cramped={...value,frames:[neutralMotionFrame(0),neutralMotionFrame(1),neutralMotionFrame(2),neutralMotionFrame(100)]};
  assert.deepEqual(motionFrameOffsetBounds(cramped,1),{min:1,max:1});assert.equal(retimeMotionFrame(cramped,1,2),null);
  const malformed=structuredClone(value);malformed.frames[1].offset=60;
  assert.equal(motionFrameOffsetBounds(malformed,1),null);assert.equal(retimeMotionFrame(malformed,1,35),null);
  const moved=retimeMotionFrame(value,1,35);
  assert.deepEqual(moved.frames.map(x=>x.offset),[0,35,60,100]);assert.deepEqual(moved.frames[1],{...value.frames[1],offset:35});
  assert.notEqual(moved.frames[1].segment.curve,value.frames[1].segment.curve);assert.deepEqual(value,before);
  assert.deepEqual(motionAnimationFrames(moved).map(x=>x.offset),[0,.35,.60,1]);
  assert.deepEqual(motionTimelineMarkers(moved).filter(x=>x.offset===35).map(x=>x.time),[325,975,1325]);
  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'heading'}});const nodeId=state.selection.primaryId;
  const read=()=>activePage(state).nodes[nodeId],send=(device,value)=>execute(state,{type:'motion.keyframes.set',payload:{nodeId,device,value}});
  send('desktop',value);const history=state.history.past.length;
  send('mobile',moved);assert.equal(state.history.past.length,history+1);
  assert.deepEqual(resolveMotionKeyframes(read(),'tablet').timeline,before);
  assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,moved);
  execute(state,{type:'history.undo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,before);
  execute(state,{type:'history.redo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,moved);
  const document=structuredClone(state.document);assert.throws(()=>send('mobile',malformed),/Kulcskockás animáció/);assert.deepEqual(state.document,document);
  execute(state,{type:'element.lock.set',payload:{nodeId,locked:true}});assert.throws(()=>send('desktop',moved));
  assert.deepEqual(resolveMotionKeyframes(read(),'desktop').timeline,before);
});

test('EDT-040 bounded selected-frame shift/duplicate/delete keeps exact gaps, endpoints, curves and finite timing',async()=>{
  const {motionFrameBatchOffsetBounds,editMotionFrameBatch,motionTimelineMarkers}=await import('../core/motion-keyframes.js');
  const value={...defaultMotionKeyframes(),duration:500,playback:{iterations:3,direction:'alternate'},
    frames:[defaultMotionKeyframes().frames[0],{...neutralMotionFrame(20),x:16,segment:{easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}}},
      {...neutralMotionFrame(30),opacity:.8,segment:{easing:'linear'}},neutralMotionFrame(70),neutralMotionFrame(100)]};
  const before=structuredClone(value);
  assert.deepEqual(motionFrameBatchOffsetBounds(value,[2,1]),{min:-19,max:39});
  assert.deepEqual(motionFrameBatchOffsetBounds(value,[1,3]),{min:-19,max:9});
  assert.deepEqual(motionFrameBatchOffsetBounds(value,[1,2,3]),{min:-19,max:29});
  const shifted=editMotionFrameBatch(value,[2,1],'shift',10);
  assert.deepEqual(shifted.indices,[1,2]);assert.deepEqual(shifted.timeline.frames.map(x=>x.offset),[0,30,40,70,100]);
  assert.deepEqual(shifted.timeline.frames[1],{...value.frames[1],offset:30});
  assert.notEqual(shifted.timeline.frames[1].segment.curve,value.frames[1].segment.curve);
  assert.deepEqual(motionTimelineMarkers(shifted.timeline).filter(x=>x.offset===30).map(x=>x.time),[150,850,1150]);
  const copy=editMotionFrameBatch(value,[2,1],'duplicate',45);
  assert.deepEqual(copy.indices,[3,4]);assert.deepEqual(copy.timeline.frames.map(x=>x.offset),[0,20,30,45,55,70,100]);
  assert.deepEqual(copy.timeline.frames[3],{...value.frames[1],offset:45});
  assert.deepEqual(copy.timeline.frames[4],{...value.frames[2],offset:55});
  assert.notEqual(copy.timeline.frames[3].segment.curve,copy.timeline.frames[1].segment.curve);
  assert.deepEqual(editMotionFrameBatch(copy.timeline,copy.indices,'remove'),{timeline:value,indices:[]});
  const allRemoved=editMotionFrameBatch(value,[1,2,3],'remove');
  assert.deepEqual(allRemoved.timeline.frames,[value.frames[0],value.frames.at(-1)]);
  assert.deepEqual(allRemoved.indices,[]);assert.equal(validateMotionTimeline(allRemoved.timeline),true);
  for(const delta of [0,40,-20,9.5,NaN,'2',Infinity])assert.equal(editMotionFrameBatch(value,[1,2],'shift',delta),null);
  for(const anchor of [0,20,60,90,100,NaN,'45',45.5])assert.equal(editMotionFrameBatch(value,[1,2],'duplicate',anchor),null);
  assert.equal(editMotionFrameBatch(copy.timeline,[1,2],'duplicate',1),null,'8-frame cap');
  assert.equal(editMotionFrameBatch(value,[1],'remove',1),null);
  assert.equal(editMotionFrameBatch(value,[1],'unsafe',1),null);
  const malformedIndices=[1,2];Object.defineProperty(malformedIndices,'0',{get(){throw Error('must not read accessor');}});
  const extraIndices=[1];extraIndices.unknown=true;
  for(const invalid of [[],[0],[4],[1,1],[1.5],['1'],[null],Array(1),malformedIndices,extraIndices,null,{0:1,length:1}]){
    assert.equal(motionFrameBatchOffsetBounds(value,invalid),null);
    assert.equal(editMotionFrameBatch(value,invalid,'remove'),null);
  }
  const invalid=structuredClone(value);invalid.frames[2].offset=20;
  assert.equal(editMotionFrameBatch(invalid,[1],'shift',3),null);
  assert.equal(editMotionFrameBatch(invalid,[1],'duplicate',45),null);
  const scroll={...scrollTimeline(),frames:[neutralMotionFrame(0),{...neutralMotionFrame(20),opacity:.3},neutralMotionFrame(40),neutralMotionFrame(100)]};
  const scrollCopy=editMotionFrameBatch(scroll,[1,2],'duplicate',50);
  assert.equal(validateMotionTimeline(scrollCopy.timeline),true);
  assert.deepEqual(scrollCopy.timeline.scrollRange,scroll.scrollRange);
  assert.notEqual(scrollCopy.timeline.scrollRange,scroll.scrollRange);
  assert.equal(scrollCopy.timeline.frames[3].opacity,.3);
  assert.equal(Object.hasOwn(scrollCopy.timeline,'playback'),false);
  assert.deepEqual(value,before,'all structural transforms stay detached');
});

test('EDT-040 selected-frame draft applies as one responsive command; undo/redo, locks and colliding node IDs stay isolated',async()=>{
  const {editMotionFrameBatch}=await import('../core/motion-keyframes.js');
  const {createEditorState,activePage}=await import('../core/state.js');
  const {execute}=await import('../core/commands.js');
  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'heading'}});
  const nodeId=state.selection.primaryId,read=()=>activePage(state).nodes[nodeId],send=(device,value)=>execute(state,{type:'motion.keyframes.set',payload:{nodeId,device,value}});
  const value={...defaultMotionKeyframes(),frames:[defaultMotionKeyframes().frames[0],neutralMotionFrame(20),neutralMotionFrame(60),neutralMotionFrame(100)]};
  send('desktop',value);
  const otherState=createEditorState(structuredClone(state.document)),before=structuredClone(state.document),other=structuredClone(otherState.document);
  const shift=editMotionFrameBatch(value,[1,2],'shift',10);
  const copy=editMotionFrameBatch(shift.timeline,[1,2],'duplicate',20),final=editMotionFrameBatch(copy.timeline,[1],'remove');
  assert.deepEqual(state.document,before,'batch draft is not model state');
  const count=state.history.past.length;
  send('mobile',final.timeline);
  assert.equal(state.history.past.length,count+1);
  assert.deepEqual(resolveMotionKeyframes(read(),'desktop').timeline,value);
  assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,final.timeline);
  assert.deepEqual(otherState.document,other,'same node ID in another document remains isolated');
  execute(state,{type:'history.undo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,value);
  execute(state,{type:'history.redo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,final.timeline);
  execute(state,{type:'element.lock.set',payload:{nodeId,locked:true}});assert.throws(()=>send('desktop',final.timeline));
  assert.deepEqual(resolveMotionKeyframes(read(),'desktop').timeline,value);
});

test('EDT-040 real Inspector marker controller preserves focus and local drafts, clamps pointer/keyboard, and cancels all transient gestures',async t=>{
  const {renderMotionKeyframesInspector}=await import('../ui/motion-keyframes.js');
  class Surface extends MotionSurface{
    constructor(tag,doc){super();this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.style={};this.attrs={};this.classList={toggle(){}};this.value='';this.textContent='';this.isConnected=true;this.rect={left:10,width:100};this.captured=null;}
    get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
    get firstElementChild(){return this.children[0]||null;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){for(const child of this.children)child.disconnect();this.children=children;}
    disconnect(){this.isConnected=false;for(const c of this.children)c.disconnect();}
    setAttribute(key,value){this.attrs[key]=String(value);}
    getBoundingClientRect(){return this.rect;}
    setPointerCapture(id){this.captured=id;}
    hasPointerCapture(id){return this.captured===id;}
    releasePointerCapture(id){if(this.captured===id)this.captured=null;}
    focus(){this.ownerDocument.activeElement=this;}
    querySelector(selector){
      const match=selector.match(/^\[data-([\w-]+)(?:="([^"]*)")?\](.*)$/);if(!match)return null;
      const key=match[1].replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
      const find=element=>{
        for(const child of element.children){
          if(Object.hasOwn(child.dataset,key)&&(match[2]===undefined||child.dataset[key]===match[2])&&
            (!match[3].includes(':checked')||child.checked)&&(!match[3].includes(':not(:disabled)')||!child.disabled))return child;
          const nested=find(child);if(nested)return nested;
        }
        return null;
      };
      return find(this);
    }
  }
  const doc=new MotionSurface(),win=new MotionSurface();doc.defaultView=win;doc.hidden=false;
  doc.createElement=tag=>new Surface(tag,doc);doc.createElementNS=(ns,tag)=>new Surface(tag,doc);
  const prior=globalThis.document;globalThis.document=doc;t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  const value={...defaultMotionKeyframes(),frames:[defaultMotionKeyframes().frames[0],{...neutralMotionFrame(20),x:16},{...neutralMotionFrame(60),opacity:.8},neutralMotionFrame(100)]};
  const original=set(sampleNode(),'desktop',value),before=structuredClone(original),patches=[],otherPatches=[];
  const panel=renderMotionKeyframesInspector(original,'desktop',{onSet:x=>patches.push(x)});
  const other=renderMotionKeyframesInspector(original,'desktop',{onSet:x=>otherPatches.push(x)});
  const walk=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const child of el.children)walk(child,fn,out);return out;},one=(root,key,value)=>walk(root,e=>e.dataset?.[key]===value)[0];
  const marker=one(panel,'motionKeyframeMarker','1'),second=one(panel,'motionKeyframeMarker','2'),rail=one(panel,'motionKeyframeRail','1');
  const row=one(panel,'motionKeyframeIndex','1'),offset=one(row,'motionKeyframeField','offset'),apply=one(panel,'motionKeyframesAction','apply');
  const body=walk(panel,el=>el.className==='motion-keyframes-body')[0],status=one(panel,'motionKeyframesStatus','1');
  assert.equal(walk(panel,el=>el.attrs.role==='slider').length,2,'endpoints are fixed');
  assert.deepEqual([marker.attrs['aria-valuemin'],marker.attrs['aria-valuemax'],marker.attrs['aria-valuenow'],marker.tabIndex],['1','59','20',0]);
  const key=(name,extra={})=>marker.onkeydown({key:name,preventDefault(){},stopPropagation(){},...extra});
  key('ArrowRight');assert.equal(offset.value,'21');key('ArrowUp',{shiftKey:true});assert.equal(offset.value,'31');
  key('End');assert.equal(offset.value,'59');assert.equal(second.attrs['aria-valuemin'],'60');
  key('Home');assert.equal(offset.value,'1');key('PageUp');assert.equal(offset.value,'11');
  assert.equal(marker.style.left,'11%');assert.equal(marker.attrs['aria-valuenow'],'11');
  assert.equal(one(panel,'motionKeyframeMarker','1'),marker,'refresh must not replace the control');
  assert.equal(one(other,'motionKeyframeMarker','1').attrs['aria-valuenow'],'20','colliding node IDs in separate panels are isolated');
  const evt=(clientX=21,pointerId=7,extra={})=>({clientX,pointerId,button:0,buttons:1,pointerType:'mouse',isPrimary:true,preventDefault(){},stopPropagation(){},...extra});
  marker.onpointerdown(evt());assert.equal(marker.captured,7);assert.equal(doc.activeElement,marker);
  marker.onpointermove(evt(100,8));assert.equal(offset.value,'11','another pointer is ignored');
  marker.onpointermove(evt(100));assert.equal(offset.value,'59');assert.equal(marker.dataset.motionMarkerDragging,'1');key('Escape');
  assert.equal(offset.value,'11');assert.equal(marker.captured,null);assert.match(status.textContent,/megszakítva/);assert.equal(doc.count()+win.count(),0);
  for(const cancel of [
    ()=>marker.onpointercancel(evt()),()=>doc.fire('lostpointercapture',evt()),()=>win.fire('blur'),
    ()=>{doc.hidden=true;doc.fire('visibilitychange');doc.hidden=false;},
    ()=>{rail.rect.width=120;marker.onpointermove(evt(44));rail.rect.width=100;}
  ]){
    marker.onpointerdown(evt());marker.onpointermove(evt(44));assert.equal(offset.value,'34');cancel();assert.equal(offset.value,'11');assert.equal(marker.captured,null);assert.equal(doc.count()+win.count(),0);
  }
  marker.onpointerdown(evt());marker.onpointerup(evt(45,7,{buttons:0}));
  assert.equal(offset.value,'35');assert.equal(marker.attrs['aria-valuenow'],'35');assert.equal(marker.captured,null);assert.equal(doc.count()+win.count(),0);
  assert.equal(patches.length,0);assert.deepEqual(original,before);assert.equal(otherPatches.length,0);
  apply.onclick();assert.equal(patches.length,1);assert.deepEqual(patches[0].frames.map(x=>x.offset),[0,35,60,100]);assert.deepEqual(patches[0].frames[1],{...value.frames[1],offset:35});
  offset.value='60';body.oninput();assert.equal(marker.attrs['aria-disabled'],'true');apply.onclick();assert.equal(patches.length,1);assert.match(status.textContent,/egyediek/);
  offset.value='35';body.oninput();assert.equal(marker.attrs['aria-disabled'],'false');assert.equal(marker.tabIndex,0);
  const locked=renderMotionKeyframesInspector(original,'desktop',{locked:true,onSet:x=>patches.push(x)}),lockedMarker=one(locked,'motionKeyframeMarker','1');
  assert.equal(lockedMarker.attrs['aria-disabled'],'true');lockedMarker.onpointerdown(evt());assert.equal(lockedMarker.captured,null);
  lockedMarker.onkeydown({key:'ArrowRight'});assert.equal(lockedMarker.attrs['aria-valuenow'],'20');
  const discard=one(panel,'motionKeyframesAction','discard');discard.onclick();
  assert.equal(one(panel,'motionKeyframeMarker','1').attrs['aria-valuenow'],'20');assert.equal(patches.length,1,'discard is local');
  apply.onclick();assert.equal(patches.length,1,'old draw generation cannot commit');
  panel.disconnect();marker.onpointerdown(evt());one(panel,'motionKeyframesAction','apply').onclick();assert.equal(patches.length,1,'stale detached inspector cannot commit matching logical ID');
  // The actual Inspector checkbox handlers, local batch drafts and Apply
  // callback run against the same directly rendered DOM adapter.
  const batchPatches=[],batchPanel=renderMotionKeyframesInspector(original,'desktop',{onSet:x=>batchPatches.push(x)});
  const control=key=>one(batchPanel,'motionKeyframesAction',key),batchField=key=>one(batchPanel,'motionKeyframeField',key);
  const select=index=>one(batchPanel,'motionKeyframeSelect',String(index)),batchBody=walk(batchPanel,el=>el.className==='motion-keyframes-body')[0];
  const offsets=()=>walk(batchPanel,el=>el.dataset?.motionKeyframeField==='offset').map(el=>Number(el.value));
  assert.equal(walk(batchPanel,el=>Object.hasOwn(el.dataset,'motionKeyframeSelect')).length,2);
  assert.equal(control('batch-shift').disabled,true);
  select(1).checked=true;batchBody.oninput({target:select(1)});select(1).onchange();assert.equal(select(1).checked,true,'native input then change must not clear the checked state');
  control('batch-all').onclick();assert.equal(select(1).checked,true);assert.equal(select(2).checked,true);
  assert.equal(one(batchPanel,'motionKeyframeMarker','1').dataset.motionBatchSelected,'true');
  assert.equal(batchField('batchShift').min,'-19');assert.equal(batchField('batchShift').max,'39');
  const oldBatchApply=control('apply');
  batchField('batchShift').value='10';batchBody.oninput({target:batchField('batchShift')});assert.equal(control('batch-shift').disabled,false);
  control('batch-shift').onclick();assert.deepEqual(offsets(),[0,30,70,100]);assert.equal(select(1).checked,true);
  assert.equal(doc.activeElement,batchField('batchShift'),'focus returns to the exact numeric operation control after redraw');
  oldBatchApply.onclick();assert.equal(batchPatches.length,0,'old controls from a replaced draw are fenced');
  batchField('batchAnchor').value='30';batchBody.oninput({target:batchField('batchAnchor')});assert.equal(control('batch-duplicate').disabled,true);
  batchField('batchAnchor').value='20';batchBody.oninput({target:batchField('batchAnchor')});assert.equal(control('batch-duplicate').disabled,false);
  control('batch-duplicate').onclick();assert.deepEqual(offsets(),[0,20,30,60,70,100]);assert.equal(select(1).checked,true);assert.equal(select(3).checked,true);assert.equal(select(2).checked,false);
  assert.equal(doc.activeElement,batchField('batchAnchor'));
  control('batch-remove').onclick();assert.deepEqual(offsets(),[0,30,70,100]);
  assert.equal(batchPatches.length,0);assert.deepEqual(original,before);assert.equal(otherPatches.length,0);
  control('apply').onclick();assert.equal(batchPatches.length,1);assert.deepEqual(batchPatches[0].frames.map(x=>x.offset),[0,30,70,100]);
  assert.equal(one(locked,'motionKeyframeSelect','1').disabled,true);assert.equal(one(locked,'motionKeyframesAction','batch-all').disabled,true);
  const beforeDetach=control('apply');batchPanel.disconnect();beforeDetach.onclick();assert.equal(batchPatches.length,1);
});

test('EDT-040 M4 portable timeline V1 retains finite typed data and rejects non-timeline, unsafe and oversized transfers',async()=>{
  const {exportMotionTimelinePreset,importMotionTimelinePreset,MOTION_TIMELINE_TRANSFER_KIND,MOTION_TIMELINE_TRANSFER_MAX_CHARS}=await import('../core/motion-keyframes.js');
  const curve={x1:.25,y1:.05,x2:.75,y2:.95};
  const timeline={...defaultMotionKeyframes(),duration:450,delay:125,trigger:'in-view-replay',easing:'custom',curve,playback:{iterations:3,direction:'alternate'},
    frames:[{...defaultMotionKeyframes().frames[0],segment:{easing:'custom',curve}},
      {...neutralMotionFrame(30),opacity:.65,x:-18,y:15,scale:1.04,rotate:8,segment:{easing:'ease-in'}},neutralMotionFrame(100)]};
  const before=structuredClone(timeline),text=exportMotionTimelinePreset(timeline),envelope=JSON.parse(text);
  assert.deepEqual(envelope,{kind:MOTION_TIMELINE_TRANSFER_KIND,version:1,timeline});
  const result=importMotionTimelinePreset(text);
  assert.deepEqual(result,timeline);assert.notEqual(result,timeline);assert.notEqual(result.curve,timeline.curve);
  assert.notEqual(result.frames[0].segment.curve,timeline.frames[0].segment.curve);
  assert.equal(exportMotionTimelinePreset(result),text);assert.deepEqual(motionAnimationFrames(result),motionAnimationFrames(timeline));
  result.frames[1].x=16;assert.deepEqual(timeline,before);
  const scroll={...scrollTimeline(),easing:'custom',curve};assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(scroll)),scroll);
  const maximum={...timeline,frames:[timeline.frames[0],...Array.from({length:6},(_,index)=>({...neutralMotionFrame(10+index*10),opacity:.8234567890123456,x:-12.12345678901234,y:34.123456789012345,scale:.9234567890123456,rotate:1.1234567890123456,
    segment:{easing:'custom',curve:{x1:.2234567890123456,y1:.4234567890123456,x2:.6234567890123456,y2:.8234567890123456}}})),neutralMotionFrame(100)]};
  const maximal=exportMotionTimelinePreset(maximum);assert.ok(maximal.length<=MOTION_TIMELINE_TRANSFER_MAX_CHARS);assert.deepEqual(importMotionTimelinePreset(maximal),maximum);
  for(const invalid of [null,{},'',' '.repeat(MOTION_TIMELINE_TRANSFER_MAX_CHARS+1),text+' '.repeat(MOTION_TIMELINE_TRANSFER_MAX_CHARS),'{','null','[]',JSON.stringify(timeline)])
    assert.throws(()=>importMotionTimelinePreset(invalid),/^Error: Kulcskockás animáció:/);
  for(const edit of [v=>v.version=2,v=>v.version='1',v=>v.kind='component',v=>v.siteId='private-site',v=>v.userId='private-user',v=>v.timeline.nodeId='private-node',
    v=>v.timeline.rawHTML='<script>alert(1)</script>',v=>v.timeline.frames[0].x='url(javascript:alert(1))',v=>v.timeline.playback.iterations=99,
    v=>v.timeline.curve.y1=2,v=>v.timeline.frames[0].segment.easing='steps(5)',v=>v.timeline.frames[0].offset=1,v=>v.timeline.frames.at(-1).opacity=.2,
    v=>Object.defineProperty(v.timeline,'__proto__',{value:{polluted:true},enumerable:true})]){
    const bad=structuredClone(envelope);edit(bad);
    assert.throws(()=>importMotionTimelinePreset(JSON.stringify(bad)),/^Error: Kulcskockás animáció:/);
  }
  assert.throws(()=>exportMotionTimelinePreset({...timeline,siteId:'secret'}),/^Error: Kulcskockás animáció:/);
  assert.throws(()=>exportMotionTimelinePreset(Object.defineProperty(structuredClone(timeline),'duration',{get(){throw Error('accessor executed');}})),/^Error: Kulcskockás animáció:/);
  assert.equal({}.polluted,undefined);
});

test('EDT-040 M4 Inspector portable transfer edits the current local responsive timeline; one Apply, undo/redo, isolation, lock and stale context',async t=>{
  const {renderMotionKeyframesInspector}=await import('../ui/motion-keyframes.js');
  const {exportMotionTimelinePreset,importMotionTimelinePreset}=await import('../core/motion-keyframes.js');
  const {createEditorState,activePage}=await import('../core/state.js');
  const {execute}=await import('../core/commands.js');
  const {assertValidEditorDocument}=await import('../core/validation.js');
  class Surface{
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.classList={toggle(){}};this.value='';this.textContent='';this.isConnected=true;}
    get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
    get firstElementChild(){return this.children[0]||null;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children.forEach(child=>child.disconnect());this.children=children;}
    setAttribute(key,value){this.attrs[key]=String(value);}
    disconnect(){this.isConnected=false;this.children.forEach(child=>child.disconnect());}
    focus(){this.focused=true;}
    select(){this.selected=true;}
  }
  const prior=globalThis.document;globalThis.document={createElement:tag=>new Surface(tag),createElementNS:(ns,tag)=>new Surface(tag)};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
  const nodeId=state.selection.primaryId,read=()=>activePage(state).nodes[nodeId],send=(device,value)=>execute(state,{type:'motion.keyframes.set',payload:{nodeId,device,value}});
  const desktop=defaultMotionKeyframes();send('desktop',desktop);
  const otherState=createEditorState(structuredClone(state.document)),before=structuredClone(state.document),other=structuredClone(otherState.document),count=state.history.past.length;
  const panel=renderMotionKeyframesInspector(read(),'mobile',{onSet:value=>send('mobile',value)});
  const walk=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const child of el.children)walk(child,fn,out);return out;},one=(root,key,value)=>walk(root,e=>e.dataset?.[key]===value)[0];
  const action=key=>one(panel,'motionKeyframesAction',key),field=key=>one(panel,'motionKeyframeField',key),status=one(panel,'motionTimelineTransferStatus','1');
  const text=field('transferText');assert.equal(text.tagName,'textarea');assert.equal(action('transfer-export').disabled,false);
  field('duration').value='1234';action('transfer-export').onclick();assert.equal(importMotionTimelinePreset(text.value).duration,1234,'unapplied typed values export exactly');assert.ok(text.focused&&text.selected);
  assert.deepEqual(state.document,before);assert.equal(state.history.past.length,count);
  field('duration').value='5000';action('transfer-export').onclick();assert.match(status.textContent,/tartományon kívüli/);assert.equal(importMotionTimelinePreset(text.value).duration,1234,'invalid export preserves prior transfer text');
  text.value='{"kind":"unsafe"}';action('transfer-import').onclick();assert.equal(field('duration').value,'5000');assert.equal(status.dataset.motionTransferError,'true');
  const imported={...desktop,duration:885,frames:[desktop.frames[0],{...neutralMotionFrame(32),x:-27},neutralMotionFrame(100)]};
  const oldApply=action('apply');text.value=exportMotionTimelinePreset(imported);action('transfer-import').onclick();assert.match(status.textContent,/Még nincs alkalmazva/);assert.equal(status.dataset.motionTransferError,'false');
  assert.equal(field('duration').value,'885');assert.equal(walk(panel,el=>el.dataset.motionKeyframeField==='offset').length,3);assert.deepEqual(state.document,before);
  assert.equal(state.history.past.length,count);oldApply.onclick();assert.equal(state.history.past.length,count,'stale draw cannot apply');
  action('apply').onclick();assert.equal(state.history.past.length,count+1);assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,imported);assert.deepEqual(resolveMotionKeyframes(read(),'desktop').timeline,desktop);
  assert.deepEqual(otherState.document,other,'colliding IDs in a separate account/document are untouched');
  execute(state,{type:'history.undo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,desktop);
  execute(state,{type:'history.redo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,imported);
  const reloaded=createEditorState(JSON.parse(JSON.stringify(state.document)));assert.doesNotThrow(()=>assertValidEditorDocument(reloaded.document));assert.deepEqual(resolveMotionKeyframes(activePage(reloaded).nodes[nodeId],'mobile').timeline,imported);
  const empty=renderMotionKeyframesInspector(sampleNode(),'tablet',{onSet:()=>assert.fail('transfer cannot auto apply')});
  assert.equal(one(empty,'motionKeyframesAction','transfer-export').disabled,true);
  one(empty,'motionKeyframeField','transferText').value=text.value;one(empty,'motionKeyframesAction','transfer-import').onclick();
  assert.equal(one(empty,'motionKeyframesAction','transfer-export').disabled,false);assert.equal(one(empty,'motionKeyframeField','duration').value,'885');
  const locked=renderMotionKeyframesInspector(read(),'mobile',{locked:true,onSet:()=>assert.fail('locked transfer cannot apply')});
  const lockedText=one(locked,'motionKeyframeField','transferText'),lockedImport=one(locked,'motionKeyframesAction','transfer-import');lockedText.value=text.value;
  assert.equal(lockedText.disabled,true);assert.equal(lockedImport.disabled,true);lockedImport.onclick();assert.equal(one(locked,'motionTimelineTransferStatus','1').textContent,'');
  panel.disconnect();const previousText=text.value,previousStatus=status.textContent;action('transfer-export').onclick();text.value='invalid';action('transfer-import').onclick();action('apply').onclick();
  assert.equal(status.textContent,previousStatus);assert.equal(text.value,'invalid');assert.ok(previousText);assert.equal(state.history.past.length,count+1);
});

test('EDT-040 M1/M2 factory preset catalog is typed, bounded, accent-insensitive and detached',async()=>{
  const {listMotionTimelinePresets,getMotionTimelinePreset,MOTION_TIMELINE_PRESET_CATEGORIES,motionActiveDuration}=await import('../core/motion-keyframes.js');
  const all=listMotionTimelinePresets();assert.equal(all.length,21);assert.equal(new Set(all.map(p=>p.id)).size,21);
  assert.deepEqual(MOTION_TIMELINE_PRESET_CATEGORIES.map(c=>c.id),['entrance','attention','scroll']);
  assert.equal(listMotionTimelinePresets({category:'entrance'}).length,7);assert.equal(listMotionTimelinePresets({category:'attention'}).length,11);assert.equal(listMotionTimelinePresets({category:'scroll'}).length,3);
  assert.deepEqual(listMotionTimelinePresets({query:'  GORGETETT Kozelites  '}).map(p=>p.id),['scroll-zoom']);
  assert.deepEqual(listMotionTimelinePresets({category:'attention',query:'KETTŐS PULZUS'}).map(p=>p.id),['double-pulse']);
  assert.deepEqual(listMotionTimelinePresets({category:'entrance',query:'slide left'}).map(p=>p.id),['slide-left']);
  assert.deepEqual(listMotionTimelinePresets({category:'scroll',query:'pulse'}),[]);
  for(const settings of [null,[],{query:null},{query:'a'.repeat(101)},{category:'invalid'},{command:'injected'},Object.defineProperty({},'query',{get(){throw Error('must not execute');}})])assert.deepEqual(listMotionTimelinePresets(settings),[]);
  for(const preset of all){
    const timeline=getMotionTimelinePreset(preset.id),second=getMotionTimelinePreset(preset.id);
    assert.equal(validateMotionTimeline(timeline),true);assert.ok(motionActiveDuration(timeline)<=1000);
    assert.deepEqual(timeline.frames.at(-1),{...neutralMotionFrame(100),...(timeline.depth?{tilt:0}:{}),...(timeline.decoration?{strength:0}:{})});assert.notEqual(timeline.frames[0],second.frames[0]);
    assert.ok(motionAnimationFrames(timeline).some(frame=>frame.opacity!==undefined||frame.transform!==undefined||frame.filter!==undefined||frame.backgroundSize!==undefined||frame.backgroundColor!==undefined));
    timeline.frames[0].x=63;timeline.duration=120;assert.deepEqual(getMotionTimelinePreset(preset.id),second);
    assert.deepEqual(Object.keys(preset),['id','category','title','description']);
  }
  all[0].title='mutated';assert.notEqual(listMotionTimelinePresets()[0].title,'mutated');
  for(const id of ['__proto__','constructor','toString','<script>',{},null])assert.equal(getMotionTimelinePreset(id),null);
  assert.deepEqual(getMotionTimelinePreset('double-pulse').playback,{iterations:2,direction:'normal'});
  assert.equal(getMotionTimelinePreset('scroll-drift').trigger,'scroll-progress');
});

test('EDT-040 M1/M2 native gallery filtering and local loading preserve lock, responsive inheritance, stale and colliding ID boundaries',async t=>{
  const {renderMotionKeyframesInspector}=await import('../ui/motion-keyframes.js');
  const {getMotionTimelinePreset}=await import('../core/motion-keyframes.js');
  const {createEditorState,activePage}=await import('../core/state.js');
  const {execute}=await import('../core/commands.js');
  class Surface{
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.classList={toggle(){}};this.value='';this.textContent='';this.isConnected=true;}
    get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
    get firstElementChild(){return this.children[0]||null;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children.forEach(child=>child.disconnect());this.children=children;}
    setAttribute(key,value){this.attrs[key]=String(value);}
    disconnect(){this.isConnected=false;this.children.forEach(child=>child.disconnect());}
  }
  const prior=globalThis.document;globalThis.document={createElement:tag=>new Surface(tag),createElementNS:(ns,tag)=>new Surface(tag)};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
  const nodeId=state.selection.primaryId,read=()=>activePage(state).nodes[nodeId],send=(device,value)=>execute(state,{type:'motion.keyframes.set',payload:{nodeId,device,value}});
  const desktop=defaultMotionKeyframes();send('desktop',desktop);
  const before=structuredClone(state.document),count=state.history.past.length,otherState=createEditorState(structuredClone(state.document));
  const panel=renderMotionKeyframesInspector(read(),'mobile',{onSet:value=>send('mobile',value)});
  const walk=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const child of el.children)walk(child,fn,out);return out;},one=(root,key,value)=>walk(root,e=>e.dataset?.[key]===value)[0];
  const action=key=>one(panel,'motionKeyframesAction',key),field=key=>one(panel,'motionKeyframeField',key),status=one(panel,'motionPresetStatus','1');
  const query=field('presetQuery'),category=field('presetCategory'),choice=field('presetChoice');
  assert.equal(choice.children.length,17);assert.equal(choice.value,'fade-in');assert.equal(action('preset-load').disabled,false);
  category.value='attention';category.onchange();assert.equal(choice.children.length,8);query.value='kettoS pulzus';query.oninput();assert.equal(choice.children.length,1);assert.equal(choice.value,'double-pulse');
  assert.match(one(panel,'motionPresetInfo','1').textContent,/1000 ms, 3 kulcskocka/);assert.equal(action('preset-stop').disabled,true);
  query.value='no such preset';query.oninput();assert.equal(action('preset-load').disabled,true);assert.equal(action('preset-preview').disabled,true);assert.match(one(panel,'motionPresetInfo','1').textContent,/Nincs/);
  choice.value='fade-in';action('preset-load').onclick();assert.equal(field('duration').value,'600','unknown or filtered-out preset cannot load');
  query.value='kettoS pulzus';query.oninput();const staleApply=action('apply');action('preset-load').onclick();assert.match(status.textContent,/még nincs alkalmazva/);
  assert.equal(field('duration').value,'500');assert.equal(field('iterations').value,'2');assert.equal(state.history.past.length,count);assert.deepEqual(state.document,before);
  staleApply.onclick();assert.equal(state.history.past.length,count);action('apply').onclick();assert.equal(state.history.past.length,count+1);
  assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,getMotionTimelinePreset('double-pulse'));
  assert.deepEqual(resolveMotionKeyframes(read(),'desktop').timeline,desktop);assert.deepEqual(otherState.document,before);
  execute(state,{type:'history.undo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,desktop);
  execute(state,{type:'history.redo'});assert.deepEqual(resolveMotionKeyframes(read(),'mobile').timeline,getMotionTimelinePreset('double-pulse'));
  const locked=renderMotionKeyframesInspector(read(),'mobile',{locked:true,onSet:()=>assert.fail('locked preset cannot apply')});assert.equal(one(locked,'motionKeyframesAction','preset-load').disabled,true);one(locked,'motionKeyframesAction','preset-load').onclick();
  panel.disconnect();action('preset-load').onclick();action('apply').onclick();assert.equal(state.history.past.length,count+1);
});

test('EDT-040 on-click animation only applies safe finite visible feedback to button or link',async()=>{
 const {defaultClickMotionKeyframes,validateMotionTimeline,patchMotionKeyframes,resolveMotionKeyframes,validateMotionKeyframes}=await import('../core/motion-keyframes.js');
 const value=defaultClickMotionKeyframes(),button={type:'button',metadata:{}},heading={type:'heading',metadata:{}};
 assert.equal(validateMotionTimeline(value),true);assert.equal(value.trigger,'on-click');
 const applied={...button,metadata:patchMotionKeyframes(button,'desktop',value)};assert.equal(resolveMotionKeyframes(applied,'mobile').timeline.trigger,'on-click');
 assert.throws(()=>patchMotionKeyframes(heading,'desktop',value));const foreign={...heading,metadata:applied.metadata};assert.throws(()=>validateMotionKeyframes(foreign));assert.equal(resolveMotionKeyframes(foreign,'desktop').timeline,null);
 for(const edit of [v=>v.delay=1,v=>v.duration=801,v=>v.playback={iterations:2,direction:'normal'},v=>v.frames[1].opacity=.99,v=>v.frames[1].x=17,v=>v.frames[1].scale=.8,v=>v.frames[1].rotate=6]){
  const bad=structuredClone(value);edit(bad);assert.throws(()=>validateMotionTimeline(bad));
 }
});

test('private named timeline presets are bounded data-only detached values',async()=>{
 const {isValidNamedMotionPresets,normalizeNamedMotionPresets}=await import('../core/named-motion-presets.js');
 const timeline=defaultMotionKeyframes(),list=[{id:'motion-a',label:'Saját',timeline}];assert.equal(isValidNamedMotionPresets(list),true);const copy=normalizeNamedMotionPresets(list);copy[0].timeline.frames[0].x=5;assert.notEqual(copy[0].timeline.frames[0].x,list[0].timeline.frames[0].x);
 for(const invalid of [[{...list[0],nodeId:'other'}],[{...list[0],label:'bad\nname'}],[{...list[0],timeline:{...timeline,script:'evil'}}],[list[0],{...list[0],id:'motion-b',label:'SAJÁT'}]])assert.equal(isValidNamedMotionPresets(invalid),false);
 assert.deepEqual(normalizeNamedMotionPresets({unsafe:true}),[]);
});


test('portable named motion library has strict versioned envelope and explicit fresh-id merge',async()=>{
 const {exportNamedMotionPresetLibrary,importNamedMotionPresetLibrary,planNamedMotionPresetImport}=await import('../core/named-motion-presets.js');
 const a=[{id:'motion-a',label:'Saját',timeline:defaultMotionKeyframes()}],data=exportNamedMotionPresetLibrary(a);assert.deepEqual(importNamedMotionPresetLibrary(data),a);
 const parsed=JSON.parse(data);for(const invalid of [{...parsed,version:2},{...parsed,ownerId:'tenant'}, {...parsed,items:[{...a[0],nodeId:'other'}]}])assert.throws(()=>importNamedMotionPresetLibrary(JSON.stringify(invalid)));
 assert.throws(()=>planNamedMotionPresetImport(a,a,()=> 'motion-b'),/létezik/);const next=planNamedMotionPresetImport(a,[{...a[0],label:'Imported'}],()=> 'motion-b');assert.deepEqual(next.map(x=>[x.id,x.label]),[['motion-a','Saját'],['motion-b','Imported']]);next[1].timeline.frames[0].x=5;assert.notEqual(next[0].timeline.frames[0].x,next[1].timeline.frames[0].x);
});

test('named motion preset duplication creates a bounded detached copy with a fresh ID and rejects collisions',async()=>{
 const {planNamedMotionPresetDuplicate,NAMED_MOTION_PRESET_LIMITS}=await import('../core/named-motion-presets.js');
 const source={id:'motion-source',label:'Saját',timeline:defaultMotionKeyframes()},existing=[source],before=structuredClone(existing);
 const next=planNamedMotionPresetDuplicate(existing,source.id,' Saját másolat ',()=> 'motion-copy');
 assert.deepEqual(existing,before);assert.equal(next.length,2);assert.equal(next[1].label,'Saját másolat');assert.notEqual(next[0].timeline,next[1].timeline);
 next[1].timeline.frames[0].x=16;assert.equal(next[0].timeline.frames[0].x,0);
 for(const [items,id,label,makeId] of [
  [existing,'missing','Másolat',()=> 'motion-copy'],[existing,source.id,'saját',()=> 'motion-copy'],[existing,source.id,'Másolat',()=> source.id],
  [existing,source.id,'Másolat',()=> 'bad id'],[existing,source.id,'\n',()=> 'motion-copy'],[existing,source.id,'x'.repeat(NAMED_MOTION_PRESET_LIMITS.labelLength+1),()=> 'motion-copy'],
  [Array.from({length:NAMED_MOTION_PRESET_LIMITS.count},(_,i)=>({id:`motion-${i}`,label:`Preset ${i}`,timeline:defaultMotionKeyframes()})),'motion-0','Full',()=> 'motion-new']
 ])assert.throws(()=>planNamedMotionPresetDuplicate(items,id,label,makeId));
});

test('typed damped spring profiles have distinct finite native easing, exact marker inversion and portable segment support',async()=>{
 const {motionTimelineEasing,motionTimelineMarkers,exportMotionTimelinePreset,importMotionTimelinePreset,motionAnimationFrames}=await import('../core/motion-keyframes.js');
 const profiles=['spring-soft','spring-firm','spring-snap'];const times=[];
 for(const easing of profiles){
  const timeline={...defaultMotionKeyframes(),easing,frames:[defaultMotionKeyframes().frames[0],{...neutralMotionFrame(50),x:12},neutralMotionFrame(100)]};
  assert.equal(validateMotionTimeline(timeline),true);assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(timeline)),timeline);
  const css=motionTimelineEasing(timeline),stops=css.slice(7,-1).split(',').map(Number);assert.equal(stops.length,25);assert.equal(stops[0],0);assert.equal(stops.at(-1),1);assert.ok(stops.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=1&&(i===0||x>stops[i-1])));
  const marker=motionTimelineMarkers(timeline)[1];times.push(marker.time);const at=marker.time/timeline.duration*24,index=Math.floor(at),progress=stops[index]+(stops[index+1]-stops[index])*(at-index);assert.ok(Math.abs(progress-.5)<1e-8);
  const segmented=structuredClone(timeline);segmented.frames[0].segment={easing};assert.equal(validateMotionTimeline(segmented),true);assert.equal(motionTimelineEasing(segmented),'linear');assert.equal(motionAnimationFrames(segmented)[0].easing,css);
 }
 assert.ok(times[0]>times[1]&&times[1]>times[2]);
 const invalid={...defaultMotionKeyframes(),easing:'linear(0,1.5,1)'};assert.throws(()=>validateMotionTimeline(invalid));
});

test('sticky release admits the bounded scroll schema only for typed Sticky nodes',async()=>{
 const {defaultMotionKeyframes,validateMotionTimeline,patchMotionKeyframes,validateMotionKeyframes,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const timeline={...defaultMotionKeyframes(),trigger:'sticky-release',duration:600,delay:0,scrollRange:{start:90,end:0}};
 assert.doesNotThrow(()=>validateMotionTimeline(timeline));
 const node={type:'sticky',metadata:{}};node.metadata=patchMotionKeyframes(node,'desktop',timeline);
 assert.doesNotThrow(()=>validateMotionKeyframes(node));assert.equal(resolveMotionKeyframes(node,'mobile').timeline.trigger,'sticky-release');
 assert.throws(()=>patchMotionKeyframes({type:'text',metadata:{}},'desktop',timeline));assert.throws(()=>validateMotionKeyframes({...node,type:'text'}));
 assert.throws(()=>validateMotionTimeline({...timeline,delay:1}));assert.throws(()=>validateMotionTimeline({...timeline,playback:{iterations:2,direction:'normal'}}));
 assert.throws(()=>validateMotionTimeline({...timeline,scrollRange:{start:5,end:0}}));
});

test('new Sticky drawn from default palette command is genuinely authored and sticky by default',async()=>{
 const {createEditorState,activePage}=await import('../core/state.js');
 const {execute}=await import('../core/commands.js');
 const {resolveNodeStyle}=await import('../core/canvas-engine.js');
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'sticky'}});
 const node=activePage(state).nodes[state.selection.primaryId];
 assert.equal(node.metadata.contentVersion,1);assert.equal(resolveNodeStyle(node,'desktop').position,'sticky');assert.equal(resolveNodeStyle(node,'mobile').position,'sticky');
});

test('EDT-040 named finite cue markers and bounded playback speed preserve timing, retime and transfer without public cue output',async()=>{
 const {motionCycleDuration,motionActiveDuration,motionTimelineMarkers,editMotionFrame,retimeMotionFrame,exportMotionTimelinePreset,importMotionTimelinePreset,seekMotionKeyframeAnimation,motionKeyframeProgress}=await import('../core/motion-keyframes.js');
 const t={...defaultMotionKeyframes(),duration:801,delay:125,easing:'linear',playback:{iterations:2,direction:'normal',speed:2}};
 t.frames=[{...neutralMotionFrame(0),label:'Kezdés'},{...neutralMotionFrame(45),x:5,label:'Kiemelés'},{...neutralMotionFrame(100),label:'Vége'}];
 assert.equal(validateMotionTimeline(t),true);assert.equal(motionCycleDuration(t),401);assert.equal(motionActiveDuration(t),802);
 assert.deepEqual(motionTimelineMarkers(t).map(m=>[m.label,m.offset,Number(m.time.toFixed(5))]),[['Kezdés',0,125],['Kiemelés',45,305.45],['Kezdés',0,526],['Kiemelés',45,706.45],['Vége',100,927]]);
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(t)),t);
 assert.equal(retimeMotionFrame(t,1,55).frames[1].label,'Kiemelés');
 assert.equal(editMotionFrame(t,'duplicate-after',1).timeline.frames[2].label,'Kiemelés');
 assert.equal(Object.hasOwn(editMotionFrame(t,'insert-after',1).timeline.frames[2],'label'),false);
 assert.ok(motionAnimationFrames(t).every(frame=>!Object.hasOwn(frame,'label')));
 const a={pause(){},currentTime:0};assert.equal(seekMotionKeyframeAnimation(a,t,50),true);assert.equal(a.currentTime,526);assert.equal(motionKeyframeProgress(a,t),50);
 for(const edit of [v=>v.playback.speed=3,v=>v.playback.speed='2',v=>v.duration=120,v=>{v.playback.speed=.5;v.playback.iterations=4;},v=>v.frames[1].label='<img>',v=>v.frames[1].label=' a ',v=>v.frames[1].label='x'.repeat(41),v=>v.frames[1].label='a\u202eb',v=>v.frames[1].label=5,v=>{v.trigger='on-click';v.delay=0;},v=>{v.trigger='scroll-progress';v.delay=0;v.scrollRange={start:90,end:20};}]){
  const invalid=structuredClone(t);edit(invalid);assert.throws(()=>validateMotionTimeline(invalid));
 }
});

test('bounded perspective track is optional, preserves 2D JSON, interpolates and transfers typed tilt',async()=>{
 const {setMotionTimelineDepth,isDepthMotionNode,motionTimelineTracks,validateMotionTimeline,patchMotionKeyframes,resolveMotionKeyframes,motionAnimationFrames,editMotionFrame,exportMotionTimelinePreset,importMotionTimelinePreset,getMotionTimelinePreset,validatePageMotionChains}=await import('../core/motion-keyframes.js');
 const ordinary=defaultMotionKeyframes(),original=structuredClone(ordinary),depth=setMotionTimelineDepth(ordinary,true);
 assert.deepEqual(ordinary,original);assert.equal(motionTimelineTracks(ordinary).length,5);assert.equal(motionTimelineTracks(depth).length,6);assert.deepEqual(depth.depth,{axis:'y',perspective:1400});
 depth.frames[0].tilt=12;depth.depth.axis='x';depth.depth.perspective=1250;
 assert.equal(validateMotionTimeline(depth),true);assert.deepEqual(setMotionTimelineDepth(depth,false),ordinary);
 assert.match(motionAnimationFrames(depth)[0].transform,/perspective\(1250px\) rotateX\(12deg\)$/);
 assert.match(motionAnimationFrames(depth,{intensity:.5})[0].transform,/rotateX\(6deg\)$/);
 assert.match(motionAnimationFrames(depth).at(-1).transform,/rotateX\(0deg\)$/);
 const inserted=editMotionFrame(depth,'insert-after',0);assert.equal(inserted.timeline.frames[1].tilt,6);
 const dup=editMotionFrame(depth,'duplicate-after',0);assert.equal(dup.timeline.frames[1].tilt,12);
 const exported=exportMotionTimelinePreset(depth);assert.deepEqual(importMotionTimelinePreset(exported),depth);
 const node={id:'a',type:'heading',metadata:{}},next={...node,metadata:patchMotionKeyframes(node,'desktop',depth)};assert.deepEqual(resolveMotionKeyframes(next,'mobile').timeline,depth);
 assert.equal(isDepthMotionNode(node),true);for(const type of ['root','button','link','form','sticky','iframe','video']){assert.equal(isDepthMotionNode({type}),false);assert.throws(()=>patchMotionKeyframes({type,metadata:{}},'desktop',depth))}
 for(const edit of [v=>v.depth.axis='z',v=>v.depth.axis='X);url(x)',v=>v.depth.perspective=999,v=>v.depth.perspective=1801,v=>v.depth.rotation=3,v=>v.frames[0].tilt=13,v=>v.frames.at(-1).tilt=1,v=>delete v.frames[0].tilt,v=>delete v.depth,v=>v.trigger='on-click',v=>{v.trigger='scroll-progress';v.scrollRange={start:90,end:20}},v=>v.playback={iterations:1,direction:'reverse'}]){const value=structuredClone(depth);edit(value);assert.throws(()=>validateMotionTimeline(value))}
 const tiltOnly=getMotionTimelinePreset('depth-tilt');const b={...node,id:'b',metadata:patchMotionKeyframes(node,'desktop',tiltOnly)};assert.doesNotThrow(()=>validatePageMotionChains({nodes:{a:next,b},metadata:{motionChains:{version:1,desktop:['a','b']}}}));
});

test('hover feedback presets and responsive model remain bounded, neutral and non-causal',async()=>{
 const {defaultHoverMotionKeyframes,isHoverMotionNode,isPointerFeedbackTrigger,getMotionTimelinePreset,importMotionTimelinePreset,exportMotionTimelinePreset,validatePageMotionChains}=await import('../core/motion-keyframes.js');
 const value=defaultHoverMotionKeyframes(true);assert.deepEqual(value,getMotionTimelinePreset('hover-tilt'));assert.equal(validateMotionTimeline(value),true);assert.equal(isPointerFeedbackTrigger('on-hover'),true);assert.equal(isHoverMotionNode({type:'image'}),true);assert.equal(isHoverMotionNode({type:'button'}),true);
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(value)),value);
 for(const edit of [v=>v.duration=801,v=>v.delay=1,v=>v.playback={iterations:1,direction:'normal'},v=>v.frames[0].x=1,v=>v.frames[1].tilt=9,v=>v.frames[1].rotate=6,v=>v.frames[1].opacity=.9]){const bad=structuredClone(value);edit(bad);assert.throws(()=>validateMotionTimeline(bad));}
 for(const type of ['iframe','video','form','root','sticky','container']){const node={id:'bad',type,metadata:{}};assert.equal(isHoverMotionNode(node),false);assert.throws(()=>patchMotionKeyframes(node,'desktop',defaultHoverMotionKeyframes()));}
 const a={id:'a',type:'heading',metadata:{}},b={id:'b',type:'heading',metadata:{}};a.metadata=patchMotionKeyframes(a,'desktop',value);b.metadata=patchMotionKeyframes(b,'desktop',defaultMotionKeyframes());assert.deepEqual(resolveMotionKeyframes(a,'mobile').timeline,value);assert.throws(()=>validatePageMotionChains({nodes:{a,b},metadata:{motionChains:{version:1,desktop:['a','b']}}}));
});

test('finite decorative filter tracks are typed, reversible, target-limited and portable',async()=>{
 const {setMotionTimelineDecoration,setMotionTimelineDepth,isDecorationMotionNode,motionTimelineTracks,getMotionTimelinePreset,importMotionTimelinePreset,exportMotionTimelinePreset,editMotionFrame}=await import('../core/motion-keyframes.js');
 const ordinary=defaultMotionKeyframes(),value=setMotionTimelineDecoration(ordinary,'blur');value.frames[0].strength=3;
 assert.equal(motionTimelineTracks(value).length,6);assert.deepEqual(setMotionTimelineDecoration(value,null),ordinary);
 assert.equal(motionAnimationFrames(value)[0].filter,'blur(3px)');assert.equal(motionAnimationFrames(value,{intensity:.5})[0].filter,'blur(1.5px)');assert.equal(motionAnimationFrames(value).at(-1).filter,'blur(0px)');
 const inserted=editMotionFrame(value,'insert-after',0);assert.equal(inserted.timeline.frames[1].strength,1.5);
 const glow=getMotionTimelinePreset('glow-pulse');glow.decoration.color='#12AB34';assert.equal(motionAnimationFrames(glow)[1].filter,'drop-shadow(0px 0px 3px rgba(18,171,52,0.6))');assert.equal(motionAnimationFrames(glow).at(-1).filter,'drop-shadow(0px 0px 0px rgba(18,171,52,0))');
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(glow)),glow);assert.throws(()=>setMotionTimelineDepth(glow,true));
 for(const type of ['image','icon']){const node={id:type,type,metadata:{}};assert.equal(isDecorationMotionNode(node),true);const applied=set(node,'desktop',glow);assert.deepEqual(resolveMotionKeyframes(applied,'mobile').timeline,glow);assert.equal(resolveMotionKeyframes(set(applied,'mobile',null),'mobile').timeline,null);}
 for(const type of ['root','heading','text','button','link','form','iframe','video','container']){const node={id:type,type,metadata:{}};assert.equal(isDecorationMotionNode(node),false);assert.throws(()=>set(node,'desktop',glow));}
 for(const edit of [v=>v.decoration.color='url(https://evil.invalid)',v=>v.decoration.color='#1234',v=>v.decoration.extra='x',v=>v.decoration.kind='blur',v=>v.decoration.kind='svg',v=>v.frames[1].strength=3.1,v=>v.frames[1].strength=-1,v=>v.frames[1].strength='3',v=>v.frames[2].strength=1,v=>delete v.frames[0].strength,v=>v.duration=801,v=>v.delay=1,v=>v.playback={iterations:1,direction:'normal'},v=>v.trigger='on-hover',v=>v.trigger='in-view-replay',v=>v.depth={axis:'x',perspective:1400}]){
  const bad=structuredClone(glow);edit(bad);assert.throws(()=>validateMotionTimeline(bad));}
 assert.ok(motionAnimationFrames(ordinary).every(frame=>!Object.hasOwn(frame,'filter')));
});

test('EDT-040 typed gradient decoration is only valid for a passive versioned spacer, uses bounded numeric frames and round-trips',async()=>{
 const {isDecorationMotionNode,setMotionTimelineDecoration,getMotionTimelinePreset,validateMotionTimeline,patchMotionKeyframes,motionAnimationFrames,motionTimelineTracks,importMotionTimelinePreset,exportMotionTimelinePreset,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const value=getMotionTimelinePreset('gradient-drift'),spacer={id:'space',type:'spacer',metadata:{spacerVersion:1},children:[]};
 assert.ok(isDecorationMotionNode(spacer,'gradient'));assert.equal(isDecorationMotionNode(spacer,'blur'),false);assert.equal(isDecorationMotionNode({type:'spacer',metadata:{},children:[]},'gradient'),false);
 assert.equal(isDecorationMotionNode({...spacer,children:['x']},'gradient'),false);assert.equal(isDecorationMotionNode({type:'divider'},'gradient'),false);
 assert.equal(motionTimelineTracks(value).at(-1).label,'Színátmenet · ×10%');
 assert.deepEqual(motionAnimationFrames(value,{gradientPosition:[50,100]}).map(k=>[k.backgroundSize,k.backgroundPosition]),[['100% 100%','50% 100%'],['130% 100%','100% 100%'],['100% 100%','50% 100%']]);
 value.decoration.axis='y';assert.deepEqual(motionAnimationFrames(value,{gradientPosition:[50,100],intensity:.5})[1],{offset:.5,backgroundSize:'100% 115%',backgroundPosition:'50% 50%'});
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(value)),value);
 const applied={...spacer,metadata:patchMotionKeyframes(spacer,'desktop',value)};assert.deepEqual(resolveMotionKeyframes(applied,'mobile').timeline,value);assert.equal(resolveMotionKeyframes({...applied,metadata:patchMotionKeyframes(applied,'mobile',null)},'mobile').timeline,null);
 assert.deepEqual(setMotionTimelineDecoration(value,null).frames.map(f=>Object.hasOwn(f,'strength')),[false,false,false]);
 for(const node of [{type:'icon',metadata:{}},{type:'image',metadata:{}},{type:'heading',metadata:{}},{type:'divider',metadata:{}},{...spacer,children:['forged']}])assert.throws(()=>patchMotionKeyframes(node,'desktop',value),/dekoratív üres tér/);
 for(const edit of [v=>v.decoration.axis='url(evil)',v=>v.decoration.extra='x',v=>v.frames[1].strength=3.1,v=>v.frames.at(-1).strength=.25,v=>v.duration=801,v=>v.delay=100,v=>v.trigger='on-hover',v=>v.playback={iterations:2,direction:'normal'}]){const bad=structuredClone(value);edit(bad);assert.throws(()=>validateMotionTimeline(bad));}
});

test('EDT-040 color pulse uses bounded opaque RGB mixing, one excursion and only versioned decorative spacer',async()=>{
 const {isDecorationMotionNode,setMotionTimelineDecoration,getMotionTimelinePreset,validateMotionTimeline,patchMotionKeyframes,motionAnimationFrames,motionTimelineTracks,importMotionTimelinePreset,exportMotionTimelinePreset,resolveMotionKeyframes}=await import('../core/motion-keyframes.js');
 const value=getMotionTimelinePreset('color-pulse'),spacer={id:'space',type:'spacer',metadata:{spacerVersion:1},children:[]};value.decoration.color='#c86400';
 assert.ok(isDecorationMotionNode(spacer,'color'));assert.equal(isDecorationMotionNode({type:'spacer',metadata:{},children:[]},'color'),false);assert.equal(isDecorationMotionNode({...spacer,children:['x']},'color'),false);
 assert.equal(motionTimelineTracks(value).at(-1).label,'Színkeverés · ×10%');assert.deepEqual(motionAnimationFrames(value,{backgroundRgb:[0,0,100]}).map(k=>k.backgroundColor),['rgb(0, 0, 100)','rgb(60, 30, 70)','rgb(0, 0, 100)']);assert.equal(motionAnimationFrames(value,{backgroundRgb:[0,0,100],intensity:.5})[1].backgroundColor,'rgb(30, 15, 85)');
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(value)),value);const applied={...spacer,metadata:patchMotionKeyframes(spacer,'desktop',value)};assert.deepEqual(resolveMotionKeyframes(applied,'mobile').timeline,value);assert.equal(resolveMotionKeyframes({...applied,metadata:patchMotionKeyframes(applied,'mobile',null)},'mobile').timeline,null);
 assert.deepEqual(setMotionTimelineDecoration(value,null).frames.map(f=>Object.hasOwn(f,'strength')),[false,false,false]);
 for(const node of [{type:'icon',metadata:{}},{type:'image',metadata:{}},{type:'heading',metadata:{}},{type:'divider',metadata:{}},{...spacer,children:['forged']}])assert.throws(()=>patchMotionKeyframes(node,'desktop',value),/dekoratív üres tér/);
 for(const edit of [v=>v.decoration.color='url(evil)',v=>v.decoration.color='#1234',v=>v.decoration.axis='x',v=>v.frames[1].strength=3.1,v=>v.frames.at(-1).strength=.25,v=>v.frames[0].strength=.25,v=>v.frames[1].opacity=.95,v=>v.duration=399,v=>v.duration=801,v=>v.delay=100,v=>v.trigger='on-hover',v=>v.playback={iterations:2,direction:'normal'},v=>v.frames.splice(2,0,{...v.frames[1],offset:60,strength:1},{...v.frames[1],offset:80,strength:2})]){const bad=structuredClone(value);edit(bad);assert.throws(()=>validateMotionTimeline(bad));}
});

test('EDT-040 typed animation pivot is transferable, responsive and rejects unsupported nodes, anchors and triggers',async()=>{
 const {getMotionTimelinePreset,validateMotionTimeline,motionAnimationFrames,patchMotionKeyframes,resolveMotionKeyframes,exportMotionTimelinePreset,importMotionTimelinePreset}=await import('../core/motion-keyframes.js');
 const t=getMotionTimelinePreset('corner-pivot');
 assert.deepEqual(t.origin,{x:0,y:0});
 assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(t)),t);
 for(const x of [0,50,100])for(const y of [0,50,100]){
  const v={...t,origin:{x,y}};assert.equal(validateMotionTimeline(v),true);
  assert.ok(motionAnimationFrames(v).every(frame=>frame.transformOrigin===x+'% '+y+'%'));
 }
 const node={type:'heading',metadata:{}},next={...node,metadata:patchMotionKeyframes(node,'desktop',t)};
 assert.deepEqual(resolveMotionKeyframes(next,'mobile').timeline,t);
 const mobile={...next,metadata:patchMotionKeyframes(next,'mobile',null)};
 assert.equal(resolveMotionKeyframes(mobile,'mobile').timeline,null);
 for(const origin of [{x:25,y:50},{x:'0',y:0},{x:0,y:0,z:0},null,Object.defineProperty({y:0},'x',{enumerable:true,get(){throw Error('accessor executed')}})])assert.throws(()=>validateMotionTimeline({...t,origin}),/forgáspont/);
 assert.throws(()=>patchMotionKeyframes({type:'button',metadata:{}},'desktop',t),/forgáspont/);
 assert.throws(()=>validateMotionTimeline({...t,trigger:'in-view-replay'}),/forgáspont/);
 assert.throws(()=>validateMotionTimeline({...getMotionTimelinePreset('glow-pulse'),origin:t.origin}),/forgáspont/);
 assert.throws(()=>validateMotionTimeline({...getMotionTimelinePreset('fade-in'),origin:t.origin}),/forgáspont/);
 assert.ok(motionAnimationFrames(getMotionTimelinePreset('zoom-in')).every(frame=>!Object.hasOwn(frame,'transformOrigin')));
});

test('EDT-040 typed horizontal scroll uses the bounded scroll model and restricts eligible visual nodes',async()=>{
 const {getMotionTimelinePreset,validateMotionTimeline,patchMotionKeyframes,resolveMotionKeyframes,exportMotionTimelinePreset,importMotionTimelinePreset,motionScrollProgress}=await import('../core/motion-keyframes.js');
 const t=getMotionTimelinePreset('horizontal-drift');assert.equal(t.trigger,'horizontal-progress');assert.deepEqual(importMotionTimelinePreset(exportMotionTimelinePreset(t)),t);
 assert.equal(motionScrollProgress(220,400,{start:90,end:20}),.5);
 const n={type:'heading',metadata:{}},next={...n,metadata:patchMotionKeyframes(n,'desktop',t)};assert.deepEqual(resolveMotionKeyframes(next,'tablet').timeline,t);assert.equal(resolveMotionKeyframes({...next,metadata:patchMotionKeyframes(next,'mobile',null)},'mobile').timeline,null);
 for(const type of ['root','button','link','iframe','form','sticky'])assert.throws(()=>patchMotionKeyframes({type,metadata:{}},'desktop',t));
 for(const edit of [v=>v.delay=1,v=>v.playback={iterations:2,direction:'normal'},v=>v.scrollRange.extra='x',v=>v.scrollRange={start:50,end:45},v=>v.frames[0].opacity=.1,v=>v.origin={x:0,y:0},v=>v.depth={axis:'x',perspective:1400},v=>v.decoration={kind:'blur'}]){const v=structuredClone(t);edit(v);assert.throws(()=>validateMotionTimeline(v));}
});
