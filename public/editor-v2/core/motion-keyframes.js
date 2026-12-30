import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
// EDT-040 M2: finite, typed per-node keyframes. Native Web Animations only.
// Inspired by Motion v12.23.24's MIT-licensed WAAPI offset/timing adapter;
// this implementation deliberately has no dependency, retained fill or unbounded repeats.
const DEVICES = Object.freeze(['desktop', 'tablet', 'mobile']);
const own = (value, key) => Object.hasOwn(value, key);
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
const exact = (value, keys) => record(value) && Reflect.ownKeys(value).every(key => keys.includes(key)) &&
  keys.every(key => {
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    return descriptor?.enumerable===true && own(descriptor,'value');
  });
const number = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && number(value, min, max);
const clone = value => structuredClone(value);
const fail = message => { throw new Error(`Kulcskockás animáció: ${message}`); };
export const MOTION_KEYFRAME_LIMITS = Object.freeze({ minFrames: 2, maxFrames: 8, maxNodes: 64,
  minDuration: 120, maxDuration: 2000, maxDelay: 1000 });
// Native public effects share a document-wide lease across page and shell mounts.
// Each admitted active/paused effect owns one slot, not each configured node.
// Saturation leaves the unanimated steady state visible, without delaying input.
export const MOTION_RUNTIME_BUDGET=Object.freeze({desktop:12,tablet:10,mobile:8});
const documentMotionSlots=new WeakMap();
export function reserveMotionSlot(doc,device){
 if(!doc||typeof doc!=='object')return null;
 let slots=documentMotionSlots.get(doc);
 if(!slots){slots=new Set();documentMotionSlots.set(doc,slots)}
 const limit=Object.hasOwn(MOTION_RUNTIME_BUDGET,device)?MOTION_RUNTIME_BUDGET[device]:MOTION_RUNTIME_BUDGET.mobile;
 if(slots.size>=limit)return null;
 const token=Symbol();slots.add(token);
 return ()=>{slots.delete(token);if(!slots.size&&documentMotionSlots.get(doc)===slots)documentMotionSlots.delete(doc)};
}
export const MOTION_KEYFRAME_EASINGS = Object.freeze(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(0.22,1,0.36,1)', 'custom','spring-soft','spring-firm','spring-snap']);
export const MOTION_KEYFRAME_TRIGGERS = Object.freeze(['on-load', 'in-view', 'in-view-replay', 'scroll-progress','horizontal-progress','sticky-release','on-click','on-hover']);
export const MOTION_CLICK_LIMITS=Object.freeze({maxDuration:800,maxOffset:16,minScale:.9,maxScale:1.1,maxRotate:5});
export const isClickMotionNode=node=>['button','link'].includes(node?.type);
export const MOTION_HOVER_LIMITS=Object.freeze({...MOTION_CLICK_LIMITS,maxTilt:8,maxStarts:4,minInterval:1500});
export const isHoverMotionNode=node=>isClickMotionNode(node)||isDepthMotionNode(node);
export const isPointerFeedbackTrigger=trigger=>trigger==='on-click'||trigger==='on-hover';
export const isStickyMotionNode=node=>node?.type==='sticky';
export const isHorizontalMotionNode=node=>isDepthMotionNode(node);
export const isScrollMotionTrigger=trigger=>trigger==='scroll-progress'||trigger==='horizontal-progress'||trigger==='sticky-release';
export const MOTION_CURVE_DEFAULTS = Object.freeze({ x1:0.22, y1:1, x2:0.36, y2:1 });
export const MOTION_PLAYBACK_DIRECTIONS = Object.freeze(['normal','reverse','alternate','alternate-reverse']);
export const MOTION_MAX_ITERATIONS = 4;
export const MOTION_PLAYBACK_SPEEDS=Object.freeze([.5,.75,1,1.25,1.5,2]);
export const MOTION_CUE_MAX_CHARS=40;
const validCue=value=>typeof value==='string'&&value.length>0&&value.length<=MOTION_CUE_MAX_CHARS&&value===value.trim()&&!/[<>\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(value);
export const MOTION_REPLAY_LIMITS = Object.freeze({ maxStarts:4, minInterval:2000 });
export const MOTION_SCROLL_RANGE_DEFAULTS = Object.freeze({ start:90, end:20 });
export const MOTION_SCROLL_MIN_SPAN = 10;
export const MOTION_SCROLL_MIN_OPACITY = 0.25;
export const MOTION_KEYFRAME_TRACKS = Object.freeze([
  Object.freeze({ key: 'opacity', label: 'Átlátszóság ×', min: 0, max: 1, step: 0.05, neutral: 1 }),
  Object.freeze({ key: 'x', label: 'X · px', min: -64, max: 64, step: 1, neutral: 0 }),
  Object.freeze({ key: 'y', label: 'Y · px', min: -64, max: 64, step: 1, neutral: 0 }),
  Object.freeze({ key: 'scale', label: 'Méret ×', min: 0.8, max: 1.2, step: 0.01, neutral: 1 }),
  Object.freeze({ key: 'rotate', label: 'Forgatás · °', min: -15, max: 15, step: 1, neutral: 0 })
]);
// Optional v1 extension: existing 2D timelines and their neutral frames stay
// byte-for-byte unchanged. No arbitrary transform functions or perspective CSS.
export const MOTION_DEPTH_LIMITS=Object.freeze({minPerspective:1000,maxPerspective:1800,maxAngle:12,maxDimension:1600});
const DEPTH_TRACK=Object.freeze({key:'tilt',label:'Térbeli billenés · °',min:-MOTION_DEPTH_LIMITS.maxAngle,max:MOTION_DEPTH_LIMITS.maxAngle,step:1,neutral:0});
const DEPTH_TRACKS=Object.freeze([...MOTION_KEYFRAME_TRACKS,DEPTH_TRACK]);
// Decorative paint effects are deliberately finite and small; filters affect image/icon, gradient and color only a passive versioned spacer.
export const MOTION_DECORATION_LIMITS=Object.freeze({maxStrength:3,maxDuration:800,maxDimension:480,maxArea:160000});
export const MOTION_PAINT_BUDGET=Object.freeze({desktop:2,tablet:1,mobile:1});
export const MOTION_FILTER_BUDGET=MOTION_PAINT_BUDGET; // compatibility with earlier audit consumers
const FILTER_TRACK=Object.freeze({key:'strength',label:'Képi effekt · px',min:0,max:MOTION_DECORATION_LIMITS.maxStrength,step:.25,neutral:0});
const FILTER_TRACKS=Object.freeze([...MOTION_KEYFRAME_TRACKS,FILTER_TRACK]);
const GRADIENT_TRACKS=Object.freeze([...MOTION_KEYFRAME_TRACKS,Object.freeze({...FILTER_TRACK,label:'Színátmenet · ×10%'})]);
const COLOR_TRACKS=Object.freeze([...MOTION_KEYFRAME_TRACKS,Object.freeze({...FILTER_TRACK,label:'Színkeverés · ×10%'})]);
export const motionTimelineTracks=timeline=>record(timeline)&&own(timeline,'depth')?DEPTH_TRACKS:record(timeline)&&own(timeline,'decoration')?(timeline.decoration?.kind==='gradient'?GRADIENT_TRACKS:timeline.decoration?.kind==='color'?COLOR_TRACKS:FILTER_TRACKS):MOTION_KEYFRAME_TRACKS;
export const isDecorationMotionNode=(node,kind)=>{
  const gradient=node?.type==='spacer'&&node.metadata?.spacerVersion===1&&Array.isArray(node.children)&&node.children.length===0;
  const filter=['image','icon'].includes(node?.type);
  return kind==='gradient'||kind==='color'?gradient:kind==='blur'||kind==='glow'?filter:kind===undefined&&(filter||gradient);
};
export const isDecorationMotionTrigger=trigger=>['on-load','in-view'].includes(trigger);
const validDecoration=value=>record(value)&&(
  exact(value,['kind'])&&value.kind==='blur'||
  exact(value,['kind','color'])&&['glow','color'].includes(value.kind)&&typeof value.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color)||
  exact(value,['kind','axis'])&&value.kind==='gradient'&&['x','y'].includes(value.axis)
);
export function setMotionTimelineDecoration(timeline,kind){
  validateMotionTimeline(timeline);
  const next=clone(timeline);
  if(kind===null){delete next.decoration;for(const frame of next.frames)delete frame.strength;}
  else{
    if(!['blur','glow','gradient','color'].includes(kind)||next.depth||next.origin||!isDecorationMotionTrigger(next.trigger)||next.duration>MOTION_DECORATION_LIMITS.maxDuration||next.delay!==0||own(next,'playback'))fail('képi effekt csak egyszeri, legfeljebb 800 ms-os megjelenéshez, késleltetés, ismétlés és térhatás nélkül választható.');
    next.decoration=kind==='blur'?{kind}:kind==='gradient'?{kind,axis:next.decoration?.axis??'x'}:{kind,color:next.decoration?.color??'#ff4545'};
    for(const frame of next.frames)if(!own(frame,'strength'))frame.strength=0;
  }
  validateMotionTimeline(next);return next;
}
export const isDepthMotionNode=node=>['heading','text','image','icon','badge','quote','card'].includes(node?.type);
// Explicit animation-only pivot: nine finite anchors, never raw CSS.
// Eligibility is intentionally conservative: the public effect never changes a pre-existing transform pivot.
export const isOriginMotionNode=isDepthMotionNode;
export const isOriginMotionTrigger=trigger=>['on-load','in-view'].includes(trigger);
const validOrigin=value=>exact(value,['x','y'])&&[0,50,100].includes(value.x)&&[0,50,100].includes(value.y);
export const isDepthMotionTrigger=trigger=>['on-load','in-view','in-view-replay','on-hover'].includes(trigger);
const validDepth=value=>exact(value,['axis','perspective'])&&['x','y'].includes(value.axis)&&integer(value.perspective,MOTION_DEPTH_LIMITS.minPerspective,MOTION_DEPTH_LIMITS.maxPerspective);
export function setMotionTimelineDepth(timeline,enabled){
  validateMotionTimeline(timeline);
  const next=clone(timeline);
  if(enabled){
    if(next.decoration||!isDepthMotionTrigger(next.trigger))fail('térbeli billenés csak időalapú megjelenéshez vagy egér föléhúzásához választható.');
    if(!own(next,'depth')){next.depth={axis:'y',perspective:1400};for(const frame of next.frames)frame.tilt=0;}
  }else{delete next.depth;for(const frame of next.frames)delete frame.tilt;}
  validateMotionTimeline(next);return next;
}
const FRAME_KEYS = ['offset', ...MOTION_KEYFRAME_TRACKS.map(track => track.key)];
const TIMELINE_KEYS = ['trigger', 'duration', 'delay', 'easing', 'frames'];
const CURVE_KEYS = ['x1','y1','x2','y2'];
const validCurve = curve => exact(curve,CURVE_KEYS) && CURVE_KEYS.every(key=>number(curve[key],0,1));
const validSegment = segment => {
  const custom=record(segment)&&Object.getOwnPropertyDescriptor(segment,'easing')?.value==='custom';
  return exact(segment,custom?['easing','curve']:['easing']) &&
    MOTION_KEYFRAME_EASINGS.includes(segment.easing) && (!custom||validCurve(segment.curve));
};
const validPlayback = playback => exact(playback,record(playback)&&own(playback,'speed')?['iterations','direction','speed']:['iterations','direction']) &&
  integer(playback.iterations,1,MOTION_MAX_ITERATIONS) && MOTION_PLAYBACK_DIRECTIONS.includes(playback.direction) && (!own(playback,'speed')||MOTION_PLAYBACK_SPEEDS.includes(playback.speed));
const playbackOf = timeline => own(timeline,'playback') ? timeline.playback : {iterations:1,direction:'normal'};
// The authored delay is absolute; speed affects only the finite active cycle.
// Integer millisecond rounding keeps shared timeline clocks and seek bounds exact.
const cycleDuration=timeline=>Math.round(timeline.duration/(playbackOf(timeline).speed??1));
const activeDuration = timeline => cycleDuration(timeline)*playbackOf(timeline).iterations;
const reversedIteration = (direction,index) => direction==='reverse'||(direction==='alternate'&&index%2===1)||(direction==='alternate-reverse'&&index%2===0);
const usesSegments = timeline => timeline.frames.some(frame=>own(frame,'segment'));
// Critically damped, monotone unit-step spring responses. Normalize each
// to the exact neutral endpoint; bound all interpolation to authored track
// limits. The finite code-owned profiles never accept arbitrary CSS.
const SPRING_RATES=Object.freeze({'spring-soft':4,'spring-firm':6,'spring-snap':9});
const springResponse=(t,rate)=>1-(1+rate*t)*Math.exp(-rate*t);
function springStops(easing){
 if(!Object.hasOwn(SPRING_RATES,easing))return null;
 const rate=SPRING_RATES[easing],end=springResponse(1,rate);
 return Array.from({length:25},(_,index)=>index===0?0:index===24?1:Number((springResponse(index/24,rate)/end).toFixed(6)));
}
const easingCss = setting => setting.easing==='custom' ? `cubic-bezier(${CURVE_KEYS.map(key=>setting.curve[key]).join(',')})` : Object.hasOwn(SPRING_RATES,setting.easing)?`linear(${springStops(setting.easing).join(',')})`:setting.easing;

const validScrollRange = range => exact(range, ['start','end']) && integer(range.start,0,100) && integer(range.end,0,100) && range.start-range.end>=MOTION_SCROLL_MIN_SPAN;
// Optional trusted authored-registry context. Existing callers omit it,
// retaining exact three-device behavior. No scope is admitted from raw JSON.
const scopeIds=registry=>registry===undefined?DEVICES:isCompiledAuthoredBreakpointRegistry(registry)?registry.ids:fail('érvénytelen töréspont-regiszter.');
const scopeKeys=registry=>['version',...scopeIds(registry)];
export const neutralMotionFrame = offset => ({ offset, ...Object.fromEntries(MOTION_KEYFRAME_TRACKS.map(track => [track.key, track.neutral])) });
export function defaultMotionKeyframes() {
  return { trigger: 'on-load', duration: 600, delay: 0, easing: 'ease-out',
    frames: [{ ...neutralMotionFrame(0), opacity: 0.4, y: 12 }, neutralMotionFrame(100)] };
}

// Schema is exhaustive and JSON-only. No property names, CSS snippets, easing
// expressions, composed strings, unbounded timing or duplicate offsets.
export function defaultClickMotionKeyframes(){
  return {trigger:'on-click',duration:280,delay:0,easing:'ease-out',frames:[neutralMotionFrame(0),{...neutralMotionFrame(45),scale:.96},neutralMotionFrame(100)]};
}
export function defaultHoverMotionKeyframes(depth=false){
  const frames=[neutralMotionFrame(0),{...neutralMotionFrame(50),scale:1.04},neutralMotionFrame(100)];
  return {trigger:'on-hover',duration:400,delay:0,easing:'ease-in-out',...(depth?{depth:{axis:'y',perspective:1400}}:{}),frames:depth?frames.map((frame,index)=>({...frame,tilt:index===1?6:0})):frames};
}
export function validateMotionTimeline(timeline) {
  // Inspect the data descriptor rather than invoking an untrusted accessor.
  const scroll = record(timeline) && isScrollMotionTrigger(Object.getOwnPropertyDescriptor(timeline,'trigger')?.value);
  const custom = record(timeline) && Object.getOwnPropertyDescriptor(timeline,'easing')?.value === 'custom';
  const playback = record(timeline)&&own(timeline,'playback'),depth=record(timeline)&&own(timeline,'depth'),decoration=record(timeline)&&own(timeline,'decoration'),origin=record(timeline)&&own(timeline,'origin');
  const expected = [...TIMELINE_KEYS, ...(scroll?['scrollRange']:[]), ...(custom?['curve']:[]), ...(playback?['playback']:[]),...(depth?['depth']:[]),...(decoration?['decoration']:[]),...(origin?['origin']:[])];
  if (!exact(timeline, expected)) fail('ismeretlen idővonalmező.');
  if (!MOTION_KEYFRAME_TRIGGERS.includes(timeline.trigger)) fail('ismeretlen indítás.');
  if(depth&&(!isDepthMotionTrigger(timeline.trigger)||!validDepth(timeline.depth)))fail('térbeli billenés: X vagy Y tengely, 1000–1800 px perspektíva, csak időalapú megjelenés vagy egér föléhúzása.');
  if(origin&&(!validOrigin(timeline.origin)||!isOriginMotionTrigger(timeline.trigger)||decoration))fail('animációs forgáspont: kilenc rögzített pozíció, csak egyszeri megjelenéshez, dekoratív effekt nélkül.');
  if(decoration&&(depth||!validDecoration(timeline.decoration)||!isDecorationMotionTrigger(timeline.trigger)||timeline.duration>MOTION_DECORATION_LIMITS.maxDuration||timeline.delay!==0||playback))fail('dekoratív effekt: elmosás, fény, színátmenet vagy színváltás, csak egyszeri, legfeljebb 800 ms-os megjelenéshez, késleltetés, lejátszásmód és térhatás nélkül.');
  const tracks=motionTimelineTracks(timeline);
  if (!MOTION_KEYFRAME_EASINGS.includes(timeline.easing)) fail('ismeretlen időzítési görbe.');
  if (custom && !validCurve(timeline.curve)) fail('az egyéni Bézier-görbe négy 0–1 közötti véges számból álljon.');
  if (!integer(timeline.duration, MOTION_KEYFRAME_LIMITS.minDuration, MOTION_KEYFRAME_LIMITS.maxDuration) ||
      !integer(timeline.delay, 0, MOTION_KEYFRAME_LIMITS.maxDelay)) fail('az időtartam vagy késleltetés tartományon kívüli.');
  if (playback && (scroll||!validPlayback(timeline.playback)||cycleDuration(timeline)<MOTION_KEYFRAME_LIMITS.minDuration||activeDuration(timeline)>MOTION_KEYFRAME_LIMITS.maxDuration)) fail('a lejátszás 0,5–2× rögzített sebességű, legalább 120 ms ciklus, legfeljebb 4 lejátszás és összesen 2000 ms; görgetéshez nincs lejátszásmód.');
  const click=timeline.trigger==='on-click',hover=timeline.trigger==='on-hover',feedback=click||hover;
  if(feedback&&(timeline.delay!==0||timeline.duration>MOTION_CLICK_LIMITS.maxDuration||playback))fail('kattintásnál vagy egér föléhúzásánál nincs késleltetés vagy ismétlés, legfeljebb 800 ms.');
  if (scroll && (!validScrollRange(timeline.scrollRange) || timeline.delay !== 0)) fail('a görgetési tartomány 0–100%, legalább 10 százalékpont, időbeli késleltetés nélkül.');
  const frames = timeline.frames;
  if (!Array.isArray(frames) || frames.length < MOTION_KEYFRAME_LIMITS.minFrames || frames.length > MOTION_KEYFRAME_LIMITS.maxFrames ||
      Reflect.ownKeys(frames).length !== frames.length + 1 ||
      Array.from({ length: frames.length }, (_, index) => String(index)).some(key =>
        !own(frames, key) || !own(Object.getOwnPropertyDescriptor(frames, key), 'value'))) fail('2–8 kulcskocka szükséges.');
  let previous = -1;
  for (const [index, frame] of frames.entries()) {
    const segment=record(frame)&&own(frame,'segment'),cue=record(frame)&&own(frame,'label');
    if (!exact(frame,[...FRAME_KEYS,...(depth?['tilt']:[]),...(decoration?['strength']:[]),...(segment?['segment']:[]),...(cue?['label']:[])]) || !integer(frame.offset, 0, 100) || frame.offset <= previous) fail('a százalékos pozíciók legyenek egyediek és növekvők.');
    if(cue&&!validCue(frame.label))fail('a kulcskocka címkéje 1–40 karakteres egyszerű szöveg legyen, vezérlőkarakter és HTML nélkül.');
    if (segment&&(index===frames.length-1||!validSegment(frame.segment))) fail('a szegmensgörbe csak egy következő kulcskockához tartozhat, és csak ellenőrzött időzítésből állhat.');
    previous = frame.offset;
    if ((index === 0 && frame.offset !== 0) || (index === frames.length - 1 && frame.offset !== 100)) fail('0% és 100% végpont szükséges.');
    for (const track of tracks) {
      const min=scroll&&track.key==='opacity'?MOTION_SCROLL_MIN_OPACITY:track.min;
      if (!number(frame[track.key], min, track.max)) fail(`${track.label}: tartományon kívüli érték.`);
      if (index === frames.length - 1 && frame[track.key] !== track.neutral) fail('a 100%-os végpont maradjon semleges.');
    }
    if(feedback&&(frame.opacity!==1||Math.abs(frame.x)>MOTION_CLICK_LIMITS.maxOffset||Math.abs(frame.y)>MOTION_CLICK_LIMITS.maxOffset||frame.scale<MOTION_CLICK_LIMITS.minScale||frame.scale>MOTION_CLICK_LIMITS.maxScale||Math.abs(frame.rotate)>MOTION_CLICK_LIMITS.maxRotate))
      fail('mutatós visszajelzésnél az elem végig látható; X/Y ±16 px, méret 0,9–1,1, forgatás ±5°.');
    if(hover&&((index===0&&tracks.some(track=>frame[track.key]!==track.neutral))||(depth&&Math.abs(frame.tilt)>MOTION_HOVER_LIMITS.maxTilt)))fail('egér föléhúzásánál a kezdőpont semleges és a térbeli szög legfeljebb ±8°.');
  }
  if(origin&&!frames.some(frame=>frame.rotate!==0||frame.scale!==1||depth&&frame.tilt!==0))fail('az animációs forgáspont forgatást, méretezést vagy térbeli billenést igényel.');
  if(timeline.decoration?.kind==='color'){
    // One gentle color excursion, no repeated oscillation or opacity flashes.
    let falling=false;if(timeline.duration<400||frames[0].strength!==0||frames.some(frame=>frame.opacity!==1))fail('színváltás: 400–800 ms, semleges kezdő- és végpont, teljes átlátszatlanság.');
    for(let i=1;i<frames.length;i++){if(frames[i].strength<frames[i-1].strength)falling=true;else if(falling&&frames[i].strength>frames[i-1].strength)fail('színváltásnál csak egy finom erősödés és visszatérés választható.');}
  }
  // No reversed final iteration may end at a non-neutral first frame.
  // This avoids a visible jump to the authored style when the no-fill effect ends.
  const {iterations,direction}=playbackOf(timeline);
  if(reversedIteration(direction,iterations-1)&&tracks.some(track=>frames[0][track.key]!==track.neutral))
    fail('a visszafelé befejeződő lejátszáshoz a 0%-os kezdő állapotnak is semlegesnek kell lennie.');
  return true;
}

// Editor-only factory templates use the same validated finite timeline as
// every authored effect. Preset IDs are catalog selectors, never persisted
// dependencies; applying a template returns a detached editable copy.
export const MOTION_TIMELINE_PRESET_CATEGORIES=Object.freeze([
  Object.freeze({id:'entrance',label:'Megjelenés'}),
  Object.freeze({id:'attention',label:'Kiemelés'}),
  Object.freeze({id:'scroll',label:'Görgetés'})
]);
const factoryTimeline=(duration,frames,options={})=>({trigger:'on-load',duration,delay:0,easing:'ease-out',...options,
  frames:frames.map(([offset,values={}])=>({...neutralMotionFrame(offset),...(options.depth?{tilt:0}:{}),...(options.decoration?{strength:0}:{}),...values}))});
const FACTORY_TIMELINE_PRESETS=Object.freeze([
  {id:'fade-in',category:'entrance',title:'Lágy megjelenés',description:'Finom áttűnés az eredeti átlátszóságig.',keywords:'fade opacity focus',timeline:factoryTimeline(500,[[0,{opacity:.35}],[100]])},
  {id:'rise-in',category:'entrance',title:'Finom felúszás',description:'Lágy áttűnés és felfelé mozgás.',keywords:'rise slide up y',timeline:factoryTimeline(650,[[0,{opacity:.45,y:24}],[100]])},
  {id:'slide-left',category:'entrance',title:'Belépés balról',description:'Visszafogott oldalirányú belépés balról.',keywords:'slide left x drift',timeline:factoryTimeline(650,[[0,{opacity:.45,x:-36}],[100]])},
  {id:'slide-right',category:'entrance',title:'Belépés jobbról',description:'Visszafogott oldalirányú belépés jobbról.',keywords:'slide right x drift',timeline:factoryTimeline(650,[[0,{opacity:.45,x:36}],[100]])},
  {id:'zoom-in',category:'entrance',title:'Finom nagyítás',description:'Kicsinyített állapotból az eredeti méretre.',keywords:'zoom scale',timeline:factoryTimeline(550,[[0,{opacity:.65,scale:.9}],[100]])},
  {id:'settle',category:'entrance',title:'Lágy megérkezés',description:'Enyhe túllépés, majd nyugodt megállás.',keywords:'settle bounce segment curve',timeline:factoryTimeline(800,[[0,{opacity:.5,y:20,scale:.95,segment:{easing:'ease-out'}}],[70,{y:-4,scale:1.02,segment:{easing:'ease-in-out'}}],[100]],{easing:'ease-in-out'})},
  {id:'pulse',category:'attention',title:'Egyszeri pulzus',description:'Rövid méretkiemelés, változatlan végállapot.',keywords:'pulse scale',timeline:factoryTimeline(700,[[0],[45,{scale:1.07}],[100]],{easing:'ease-in-out'})},
  {id:'float',category:'attention',title:'Lebegés',description:'Egy finom fel-le mozdulat.',keywords:'float y hover',timeline:factoryTimeline(900,[[0],[50,{y:-12}],[100]],{easing:'ease-in-out'})},
  {id:'sway',category:'attention',title:'Enyhe billenés',description:'Kis szögű fordulás, majd eredeti állás.',keywords:'sway rotate tilt',timeline:factoryTimeline(900,[[0],[30,{rotate:-4}],[70,{rotate:4}],[100]],{easing:'ease-in-out'})},
  {id:'blur-reveal',category:'entrance',title:'Kép élesedése',description:'Finom, egyszeri elmosásból az eredeti képig.',keywords:'blur elmosás reveal',timeline:factoryTimeline(500,[[0,{strength:3}],[100]],{decoration:{kind:'blur'}})},
  {id:'color-pulse',category:'attention',title:'Háttér finom színváltása',description:'Egyszeri színkiemelés az eredeti dekoratív háttérhez visszatérve.',keywords:'color pulse színváltás háttér',timeline:factoryTimeline(700,[[0],[50,{strength:3}],[100]],{easing:'ease-in-out',decoration:{kind:'color',color:'#ff4545'}})},
  {id:'gradient-drift',category:'attention',title:'Színátmenet mozgása',description:'Finom egyszeri háttérmozgás a dekoratív üres térben.',keywords:'gradient drift színátmenet háttér',timeline:factoryTimeline(700,[[0],[50,{strength:3}],[100]],{easing:'ease-in-out',decoration:{kind:'gradient',axis:'x'}})},
  {id:'glow-pulse',category:'attention',title:'Képi fénykiemelés',description:'Rövid, színes fényudvar, eredeti végállapot.',keywords:'glow fény shadow',timeline:factoryTimeline(600,[[0],[50,{strength:3}],[100]],{easing:'ease-in-out',decoration:{kind:'glow',color:'#ff4545'}})},
  {id:'corner-pivot',category:'attention',title:'Sarokponti billenés',description:'Finom forgatás a bal felső sarok körül.',keywords:'pivot origin forgáspont sarok',timeline:factoryTimeline(700,[[0],[50,{rotate:8,scale:1.04}],[100]],{easing:'ease-in-out',origin:{x:0,y:0}})},
  {id:'depth-tilt',category:'attention',title:'Térhatású billenés',description:'Enyhe Y tengelyű térbeli billenés, eredeti végállapottal.',keywords:'3d perspektíva depth tilt',timeline:factoryTimeline(850,[[0],[45,{tilt:10}],[100]],{easing:'ease-in-out',depth:{axis:'y',perspective:1400}})},
  {id:'hover-pulse',category:'attention',title:'Egér föléhúzás – pulzus',description:'Finom visszajelzés egérrel, érintésnél statikus.',keywords:'hover mouse pulse',timeline:defaultHoverMotionKeyframes()},
  {id:'hover-tilt',category:'attention',title:'Egér föléhúzás – térhatás',description:'Rövid térbeli billenés, érintésnél statikus.',keywords:'hover mouse 3d tilt',timeline:defaultHoverMotionKeyframes(true)},
  {id:'double-pulse',category:'attention',title:'Kettős pulzus',description:'Két véges, enyhe kiemelés; nincs folyamatos villogás.',keywords:'pulse repeat finite',timeline:factoryTimeline(500,[[0],[50,{scale:1.04}],[100]],{easing:'ease-in-out',playback:{iterations:2,direction:'normal'}})},
  {id:'scroll-drift',category:'scroll',title:'Görgetett lebegés',description:'A nézethez kötött finom függőleges elmozdulás.',keywords:'scroll parallax drift y',timeline:factoryTimeline(900,[[0,{y:18,opacity:.75}],[50,{y:-10}],[100]],{trigger:'scroll-progress',easing:'linear',scrollRange:{...MOTION_SCROLL_RANGE_DEFAULTS}})},
  {id:'horizontal-drift',category:'scroll',title:'Vízszintes görgetett megjelenés',description:'Finom helyi görgetéshez kötött méretezés és áttűnés.',keywords:'horizontal vízszintes görgetés scroll',timeline:factoryTimeline(900,[[0,{scale:.94,opacity:.8}],[50,{scale:1.03}],[100]],{trigger:'horizontal-progress',easing:'linear',scrollRange:{...MOTION_SCROLL_RANGE_DEFAULTS}})},
  {id:'scroll-zoom',category:'scroll',title:'Görgetett közelítés',description:'A görgetési tartományon belül az eredeti méretre igazodik.',keywords:'scroll zoom parallax scale',timeline:factoryTimeline(900,[[0,{scale:.92,opacity:.8}],[65,{scale:1.02}],[100]],{trigger:'scroll-progress',easing:'linear',scrollRange:{...MOTION_SCROLL_RANGE_DEFAULTS}})}
]);
const foldedPresetText=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('hu');
export function listMotionTimelinePresets(settings={}) {
  if(!record(settings)||Reflect.ownKeys(settings).some(key=>!['category','query'].includes(key)||!own(Object.getOwnPropertyDescriptor(settings,key),'value')))return [];
  const {category='all',query=''}=settings;
  if(typeof category!=='string'||(category!=='all'&&!MOTION_TIMELINE_PRESET_CATEGORIES.some(item=>item.id===category))||typeof query!=='string'||query.length>100)return [];
  const terms=foldedPresetText(query.trim()).split(/\s+/).filter(Boolean);
  return FACTORY_TIMELINE_PRESETS.filter(item=>{
    if(category!=='all'&&category!==item.category)return false;
    const haystack=foldedPresetText([item.id,item.title,item.description,item.keywords,MOTION_TIMELINE_PRESET_CATEGORIES.find(cat=>cat.id===item.category).label].join(' '));
    return terms.every(term=>haystack.includes(term));
  }).map(({id,category,title,description})=>({id,category,title,description}));
}
export function getMotionTimelinePreset(id) {
  if(typeof id!=='string')return null;
  const preset=FACTORY_TIMELINE_PRESETS.find(item=>item.id===id);
  if(!preset)return null;
  validateMotionTimeline(preset.timeline);
  return clone(preset.timeline);
}

// Portable animation preset V1 contains just one validated timeline. It is
// intentionally not a node/account/site backup and carries no resource IDs,
// arbitrary CSS, callbacks or responsive scopes. Keep transfer text bounded
// before parsing and route imports through the same authoritative validator.
export const MOTION_TIMELINE_TRANSFER_KIND = 'sanci-editor-motion-timeline';
export const MOTION_TIMELINE_TRANSFER_MAX_CHARS = 8192;
export function exportMotionTimelinePreset(timeline) {
  validateMotionTimeline(timeline);
  const text = JSON.stringify({kind:MOTION_TIMELINE_TRANSFER_KIND,version:1,timeline:clone(timeline)},null,2);
  if(text.length>MOTION_TIMELINE_TRANSFER_MAX_CHARS)fail('az átviteli JSON túl nagy.');
  return text;
}
export function importMotionTimelinePreset(text) {
  if(typeof text!=='string'||text.length<1||text.length>MOTION_TIMELINE_TRANSFER_MAX_CHARS)
    fail('az átviteli JSON mérete legyen 1–8192 karakter.');
  let value;
  try { value=JSON.parse(text); } catch { fail('érvénytelen átviteli JSON.'); }
  if(!exact(value,['kind','version','timeline'])||value.kind!==MOTION_TIMELINE_TRANSFER_KIND||value.version!==1)
    fail('ismeretlen idővonal-átviteli formátum vagy verzió.');
  validateMotionTimeline(value.timeline);
  // JSON parsing creates a fresh, detached model. Do not copy any envelope
  // metadata or bind the imported effect to another node, page or account.
  return value.timeline;
}

export function motionCycleDuration(timeline){validateMotionTimeline(timeline);return cycleDuration(timeline);}
export function motionActiveDuration(timeline){
  validateMotionTimeline(timeline);
  return activeDuration(timeline);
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
    for (const track of motionTimelineTracks(next)) frame[track.key] = operation === 'duplicate-after' ? left[track.key] :
      Math.round((left[track.key] + (right[track.key] - left[track.key]) * ((offset - left.offset) / (right.offset - left.offset))) * 100) / 100;
    // The curve is attached to the outgoing segment of a frame, rather than
    // a mutable array index. Both resulting outgoing segments inherit the
    // left frame's explicit easing; the interpolated track value is linear
    // in the authored percentage (not sampled from a transient effect).
    if(own(left,'segment'))frame.segment=clone(left.segment);
    if(operation==='duplicate-after'&&own(left,'label'))frame.label=left.label;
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

// Marker authoring moves one interior offset without sorting frames, moving
// endpoints or changing the typed outgoing segment. Requested offsets are
// exact integers at the model boundary; UI gestures clamp before this helper.
export function motionFrameOffsetBounds(timeline,index) {
  try { validateMotionTimeline(timeline); } catch { return null; }
  if(!integer(index,1,timeline.frames.length-2))return null;
  return {min:timeline.frames[index-1].offset+1,max:timeline.frames[index+1].offset-1};
}
export function retimeMotionFrame(timeline,index,offset) {
  const bounds=motionFrameOffsetBounds(timeline,index);
  if(!bounds||!integer(offset,bounds.min,bounds.max))return null;
  const next=clone(timeline);
  next.frames[index].offset=offset;
  validateMotionTimeline(next);
  return next;
}

// Batch authoring is an editor-only transformation on a validated draft.
// The endpoints are immutable, selections are bounded unique interior frame
// indices, and invalid input never gets sorted/coerced into a mutation.
function batchFrameIndices(timeline,indices) {
  try { validateMotionTimeline(timeline); } catch { return null; }
  if(!Array.isArray(indices)||indices.length<1||indices.length>timeline.frames.length-2||
      Reflect.ownKeys(indices).length!==indices.length+1)return null;
  const selected=[];
  for(let i=0;i<indices.length;i++){
    const descriptor=Object.getOwnPropertyDescriptor(indices,String(i));
    if(!descriptor?.enumerable||!own(descriptor,'value')||!integer(descriptor.value,1,timeline.frames.length-2)||selected.includes(descriptor.value))return null;
    selected.push(descriptor.value);
  }
  return selected.sort((a,b)=>a-b);
}
function batchOffsetBounds(frames,indices){
  const selected=new Set(indices);
  let min=-99,max=99;
  for(const index of indices){
    const offset=frames[index].offset;
    // At every boundary of each selected run, leave at least one integer
    // percentage point to the stationary neighbour. No crossing or clamping.
    if(!selected.has(index-1))min=Math.max(min,frames[index-1].offset+1-offset);
    if(!selected.has(index+1))max=Math.min(max,frames[index+1].offset-1-offset);
  }
  return {min,max};
}
export function motionFrameBatchOffsetBounds(timeline,indices){
  const selected=batchFrameIndices(timeline,indices);
  return selected?batchOffsetBounds(timeline.frames,selected):null;
}

// Move a group by one exact shared delta, duplicate it at an explicit first
// percentage, or remove it. Each successful operation returns a detached
// timeline and the new local selection; callers apply that timeline via the
// existing motion.keyframes.set command (one history/undo entry).
export function editMotionFrameBatch(timeline,indices,operation,value){
  const selected=batchFrameIndices(timeline,indices);
  if(!selected)return null;
  const frames=timeline.frames;
  let resultIndices=selected;
  if(operation==='shift'){
    const {min,max}=batchOffsetBounds(frames,selected);
    if(!integer(value,min,max)||value===0)return null;
  }else if(operation==='duplicate'){
    if(frames.length+selected.length>MOTION_KEYFRAME_LIMITS.maxFrames)return null;
    const first=frames[selected[0]].offset,span=frames[selected.at(-1)].offset-first;
    if(!integer(value,1,99-span))return null;
    const occupied=new Set(frames.map(frame=>frame.offset));
    if(selected.some(index=>occupied.has(value+frames[index].offset-first)))return null;
  }else if(operation==='remove'){
    if(value!==undefined)return null;
  }else return null;
  const next=clone(timeline);
  if(operation==='shift')for(const index of selected)next.frames[index].offset+=value;
  else if(operation==='duplicate'){
    const offset=frames[selected[0]].offset,duplicates=selected.map(index=>({...clone(frames[index]),offset:value+frames[index].offset-offset}));
    const inserted=new Set(duplicates.map(frame=>frame.offset));
    next.frames.push(...duplicates);
    next.frames.sort((a,b)=>a.offset-b.offset);
    resultIndices=next.frames.flatMap((frame,index)=>inserted.has(frame.offset)?[index]:[]);
  }else{
    const removing=new Set(selected);
    next.frames=next.frames.filter((_,index)=>!removing.has(index));
    resultIndices=[];
  }
  validateMotionTimeline(next);
  return {timeline:next,indices:resultIndices};
}

function validateScopes(value,registry) {
  if (!record(value) || !own(value, 'version') ||
      Reflect.ownKeys(value).some(key => !scopeKeys(registry).includes(key) || !own(Object.getOwnPropertyDescriptor(value, key), 'value')) || value.version !== 1) fail('ismeretlen verzió vagy eszköz.');
  if (!scopeIds(registry).some(device => own(value, device))) fail('üres eszközlista.');
  for (const device of scopeIds(registry)) if (own(value, device) && value[device] !== null) validateMotionTimeline(value[device]);
}
export function validateMotionKeyframes(node,registry) {
  if (!node?.metadata || !own(node.metadata, 'motionKeyframes')) return;
  if (node.type === 'root') fail('az oldal gyökere nem animálható.');
  validateScopes(node.metadata.motionKeyframes,registry);
  if(scopeIds(registry).some(device=>{const effect=node.metadata.motionKeyframes[device]?.decoration;return effect&&!isDecorationMotionNode(node,effect.kind)}))fail('képi effekt csak képhez vagy ikonhoz, színátmenet és színváltás csak dekoratív üres térhez tartozhat.');
  if(!isOriginMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.origin))fail('animációs forgáspont csak támogatott vizuális elemhez tartozhat.');
  if(!isDepthMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.depth))fail('térbeli billenés csak támogatott vizuális elemhez tartozhat.');
  if(!isHorizontalMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.trigger==='horizontal-progress'))fail('vízszintes görgetési idővonal csak támogatott vizuális elemhez tartozhat.');
  if(!isStickyMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.trigger==='sticky-release'))fail('sticky feloldási idővonal csak a Sticky elemhez tartozhat.');
  if(!isClickMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.trigger==='on-click'))fail('kattintási idővonal csak gombhoz vagy hivatkozáshoz tartozhat.');
  if(!isHoverMotionNode(node)&&scopeIds(registry).some(device=>node.metadata.motionKeyframes[device]?.trigger==='on-hover'))fail('egér föléhúzásához támogatott vizuális elem, gomb vagy hivatkozás szükséges.');
}
// A single finite, explicit page-local causal chain per device. Keep IDs
// outside transferable node timelines/presets; complete page copies remap them.
export const MOTION_CHAIN_LIMITS=Object.freeze({maxNodes:8,maxTotal:8000});
const chainEffect=timeline=>motionTimelineTracks(timeline).some(track=>timeline.frames.some(frame=>frame[track.key]!==track.neutral));
function validateChainMembers(page,device,ids,registry){
  if(!Array.isArray(ids)||ids.length<2||ids.length>MOTION_CHAIN_LIMITS.maxNodes||
    Reflect.ownKeys(ids).length!==ids.length+1||Array.from({length:ids.length},(_,i)=>String(i)).some(k=>!own(Object.getOwnPropertyDescriptor(ids,k)||{},'value'))||
    new Set(ids).size!==ids.length||page.metadata?.sanciSiteShell===true)fail('Az eseménylánc 2–8 különböző oldalelemhez tartozhat; közös fejléc/lábléc nem láncolható.');
  let total=0;
  ids.forEach((id,index)=>{
    const node=typeof id==='string'&&id.length>0&&id.length<=200&&own(page.nodes||{},id)?page.nodes[id]:null;
    const timeline=node?.id===id?resolveMotionKeyframes(node,device,registry).timeline:null;
    if(!timeline||!chainEffect(timeline)||!(timeline.trigger==='on-load'||index===0&&timeline.trigger==='in-view'))
      fail('Az eseménylánc érvénytelen réteget vagy indítást tartalmaz. Először töröld az oldal eseményláncát.');
    total+=timeline.delay+activeDuration(timeline);
  });
  if(total>MOTION_CHAIN_LIMITS.maxTotal)fail('Az eseménylánc legfeljebb 8000 ms lehet.');
}
export function validatePageMotionChains(page,registry){
  const metadata=page?.metadata;
  if(!metadata||!own(metadata,'motionChains'))return;
  const descriptor=Object.getOwnPropertyDescriptor(metadata,'motionChains'),config=descriptor?.value;
  if(!record(config)||!own(config,'version')||Object.getOwnPropertyDescriptor(config,'version')?.value!==1||!scopeIds(registry).some(device=>own(config,device))||
    Reflect.ownKeys(config).some(key=>!scopeKeys(registry).includes(key)||!own(Object.getOwnPropertyDescriptor(config,key)||{},'value')))
    fail('érvénytelen eseménylánc-verzió vagy eszköz.');
  for(const device of scopeIds(registry))if(own(config,device))validateChainMembers(page,device,config[device],registry);
}
export function resolvePageMotionChain(page,device='desktop',registry){
  try{if(!scopeIds(registry).includes(device))return {ids:[],valid:false};validatePageMotionChains(page,registry);return {ids:clone(page?.metadata?.motionChains?.[device]||[]),valid:true};}
  catch{return {ids:[],valid:false};}
}
export function patchPageMotionChain(page,device,ids,registry){
  if(!scopeIds(registry).includes(device))fail('ismeretlen eszköz.');
  if(registry!==undefined)validatePageMotionChains(page,registry);
  const metadata={...(page?.metadata||{})},config=clone(metadata.motionChains||{version:1});
  if(ids===null)delete config[device];else config[device]=clone(ids);
  if(scopeIds(registry).some(key=>own(config,key)))metadata.motionChains=config;else delete metadata.motionChains;
  validatePageMotionChains({...page,metadata},registry);
  return metadata;
}
export function remapPageMotionChains(page,idMap,registry){
  validatePageMotionChains(page,registry);
  if(!page?.metadata?.motionChains)return undefined;
  const config={version:1};
  for(const device of scopeIds(registry))if(own(page.metadata.motionChains,device)){
    config[device]=page.metadata.motionChains[device].map(id=>idMap.get(id));
    if(config[device].some(id=>typeof id!=='string'||!id))fail('az eseménylánc eleme nem másolható.');
  }
  return config;
}
export function validatePageMotionKeyframes(page,registry) {
  let active = 0;
  for (const node of Object.values(page?.nodes || {})) {
    validateMotionKeyframes(node,registry);
    const scopes = node?.metadata?.motionKeyframes;
    if (scopes && scopeIds(registry).some(device => own(scopes, device) && scopes[device] != null)) active++;
    if (active > MOTION_KEYFRAME_LIMITS.maxNodes) fail(`oldalanként legfeljebb ${MOTION_KEYFRAME_LIMITS.maxNodes} animált elem engedélyezett.`);
  }
  validatePageMotionChains(page,registry);
}

// Public/read paths fail closed to a static element when persisted legacy data
// is invalid; a corrupt narrower override never silently starts wider motion.
export function resolveMotionKeyframes(node, device = 'desktop',registry) {
  const fallback = { timeline: null, source: null, inherited: false };
  const scopes = node?.metadata && own(node.metadata, 'motionKeyframes') ? node.metadata.motionKeyframes : null;
  if (!scopes || node?.type === 'root') return fallback;
  try {
    if(!scopeIds(registry).includes(device))return fallback;
    validateMotionKeyframes(node,registry);
    const cascade=registry===undefined?DEVICES.slice(0,DEVICES.indexOf(device)+1).reverse():registry.cascadeForScope(device);
    for(const source of cascade)if(own(scopes,source))return {timeline:scopes[source],source,inherited:source!==device};
  } catch { return fallback; }
  return fallback;
}

// Preserve unrelated metadata. Undefined means reset current scope; null means
// explicitly turn custom timeline off, including inherited desktop motion.
export function patchMotionKeyframes(node, device, value,registry) {
  if (!scopeIds(registry).includes(device) || node?.type === 'root') fail('nem támogatott elem/eszköz.');
  if (value !== undefined && value !== null) {validateMotionTimeline(value);if(value.decoration&&!isDecorationMotionNode(node,value.decoration.kind))fail('képi effekt csak képhez vagy ikonhoz, színátmenet és színváltás csak dekoratív üres térhez tartozhat.');if(value.origin&&!isOriginMotionNode(node))fail('animációs forgáspont csak támogatott vizuális elemhez tartozhat.');if(value.depth&&!isDepthMotionNode(node))fail('térbeli billenés csak támogatott vizuális elemhez tartozhat.');if(value.trigger==='horizontal-progress'&&!isHorizontalMotionNode(node))fail('vízszintes görgetési idővonal csak támogatott vizuális elemhez tartozhat.');if(value.trigger==='sticky-release'&&!isStickyMotionNode(node))fail('sticky feloldási idővonal csak a Sticky elemhez tartozhat.');if(value.trigger==='on-click'&&!isClickMotionNode(node))fail('kattintási idővonal csak gombhoz vagy hivatkozáshoz tartozhat.');if(value.trigger==='on-hover'&&!isHoverMotionNode(node))fail('egér föléhúzásához támogatott vizuális elem, gomb vagy hivatkozás szükséges.');}
  const metadata = { ...(node?.metadata || {}) };
  let scopes = { version: 1 };
  if (own(metadata, 'motionKeyframes')) {
    try { validateScopes(metadata.motionKeyframes,registry); scopes = clone(metadata.motionKeyframes); }
    catch(error) { if(registry!==undefined)throw error; /* Preserve legacy explicit repair, not silent custom-scope deletion. */ }
  }
  if (value === undefined) delete scopes[device];
  else scopes[device] = value === null ? null : clone(value);
  if (scopeIds(registry).some(key => own(scopes, key))) metadata.motionKeyframes = scopes;
  else delete metadata.motionKeyframes;
  return metadata;
}

export function motionAnimationFrames(timeline, baseline = {}) {
  validateMotionTimeline(timeline);
  const intensity=baseline.intensity===0.5?0.5:1;
  const hasOpacity = timeline.frames.some(frame => frame.opacity !== 1);
  const hasPaint=Boolean(timeline.decoration&&timeline.frames.some(frame=>frame.strength!==0));
  const gradient=timeline.decoration?.kind==='gradient',gradientPosition=Array.isArray(baseline.gradientPosition)&&baseline.gradientPosition.length===2&&baseline.gradientPosition.every(value=>number(value,0,100))?baseline.gradientPosition:[0,0];
  const colorPulse=timeline.decoration?.kind==='color',baseColor=Array.isArray(baseline.backgroundRgb)&&baseline.backgroundRgb.length===3&&baseline.backgroundRgb.every(value=>integer(value,0,255))?baseline.backgroundRgb:[32,32,32];
  const hasDepth=Boolean(timeline.depth&&timeline.frames.some(frame=>frame.tilt!==0));
  const hasTransform = hasDepth||timeline.frames.some(frame => frame.x !== 0 || frame.y !== 0 || frame.scale !== 1 || frame.rotate !== 0);
  const baseOpacity = number(baseline.opacity, 0, 1) ? baseline.opacity : 1;
  // Computed transform comes from the UA, never from persisted metadata. Only
  // accept computed 2D/3D matrices; individual CSS translate/rotate/scale remain
  // untouched and the animation is removed at rest.
  const baseTransform = typeof baseline.transform === 'string' && /^matrix(?:3d)?\([\d.,+eE\s-]+\)$/.test(baseline.transform) ? `${baseline.transform} ` : '';
  const perSegment=usesSegments(timeline);
  return timeline.frames.map((frame,index) => {
    const out = { offset: frame.offset / 100 };
    // Preserve all previously authored global timing as-is when no overrides
    // exist. With an explicit outgoing curve, the WAAPI effect clock is linear
    // and each segment receives exactly one (override or default) easing.
    if(perSegment&&index<timeline.frames.length-1)out.easing=easingCss(own(frame,'segment')?frame.segment:timeline);
    if(hasPaint){
      const strength=Number((frame.strength*intensity).toFixed(4));
      if(gradient){
        // Both dimensions are percentages; the authored single gradient has
        // no intrinsic size. At strength zero the full paint box and authored
        // position are equivalent to its resting size (auto/100% 100%).
        const axis=timeline.decoration.axis==='x'?0:1,position=[...gradientPosition];
        const original=position[axis],towards=original<=50?100:0;
        position[axis]=Number((original+(towards-original)*strength/3).toFixed(4));
        const enlarged=Number((100+10*strength).toFixed(4));
        out.backgroundSize=axis===0?`${enlarged}% 100%`:`100% ${enlarged}%`;
        out.backgroundPosition=position.map(value=>value+'%').join(' ');
      }else if(colorPulse){
        const target=timeline.decoration.color.slice(1).match(/.{2}/g).map(hex=>parseInt(hex,16));
        const result=baseColor.map((base,index)=>Math.round(base+(target[index]-base)*strength/10));
        out.backgroundColor='rgb('+result.join(', ')+')';
      }else if(timeline.decoration.kind==='blur')out.filter='blur('+strength+'px)';
      else{
        const color=timeline.decoration.color.slice(1).match(/.{2}/g).map(hex=>parseInt(hex,16));
        out.filter='drop-shadow(0px 0px '+strength+'px rgba('+color.join(',')+','+Number((strength*.2).toFixed(4))+'))';
      }
    }
    if (hasOpacity) out.opacity = baseOpacity * (intensity===1?frame.opacity:1+(frame.opacity-1)*intensity);
    if(timeline.origin)out.transformOrigin=timeline.origin.x+'% '+timeline.origin.y+'%';
    if (hasTransform) out.transform = `${baseTransform}translate(${frame.x*intensity}px, ${frame.y*intensity}px) rotate(${frame.rotate*intensity}deg) scale(${intensity===1?frame.scale:1+(frame.scale-1)*intensity})${hasDepth?` perspective(${timeline.depth.perspective}px) rotate${timeline.depth.axis.toUpperCase()}(${frame.tilt*intensity}deg)`:''}`;
    return out;
  });
}
// CSS easing is constructed only from the typed, bounded numeric points.
export function motionTimelineEasing(timeline) {
  validateMotionTimeline(timeline);
  return usesSegments(timeline)?'linear':easingCss(timeline);
}
// Nominal keyframe offsets land at non-linear effect times in legacy global
// easing mode. Solve the bounded monotonic cubic's output for its parameter,
// then read the corresponding time. Explicit segments already use a linear
// effect clock. All endpoints are exact; no parsed/arbitrary CSS is involved.
const PRESET_CURVES=Object.freeze({
  ease:[.25,.1,.25,1],'ease-in':[.42,0,1,1],'ease-out':[0,0,.58,1],
  'ease-in-out':[.42,0,.58,1],'cubic-bezier(0.22,1,0.36,1)':[.22,1,.36,1]
});
const curveAxis=(t,a,b)=>3*(1-t)*(1-t)*t*a+3*(1-t)*t*t*b+t*t*t;
function markerProgress(timeline,offset){
  if(offset===0||offset===100||usesSegments(timeline)||timeline.easing==='linear')return offset/100;
  const stops=springStops(timeline.easing);
  if(stops){
    // Invert the exact piecewise-linear native easing stops rather than
    // using the unsampled analytic curve, so marker times match WAAPI.
    const value=offset/100;
    for(let i=1;i<stops.length;i++)if(value<=stops[i])return ((i-1)+(value-stops[i-1])/(stops[i]-stops[i-1]))/(stops.length-1);
    return 1;
  }
  const [x1,y1,x2,y2]=timeline.easing==='custom'?CURVE_KEYS.map(key=>timeline.curve[key]):PRESET_CURVES[timeline.easing];
  let low=0,high=1;
  for(let i=0;i<32;i++){
    const t=(low+high)/2;
    if(curveAxis(t,y1,y2)<offset/100)low=t;else high=t;
  }
  return curveAxis((low+high)/2,x1,x2);
}
export function motionTimelineMarkers(timeline){
  validateMotionTimeline(timeline);
  const {iterations,direction}=playbackOf(timeline),markers=[];
  for(let iteration=0;iteration<iterations;iteration++){
    const reversed=reversedIteration(direction,iteration);
    const frames=reversed?[...timeline.frames].reverse():timeline.frames;
    for(const [index,frame] of frames.entries()){
      // At an internal boundary the native clock has entered the next
      // iteration. Expose that single seekable marker rather than two
      // contradictory offsets at the same instant.
      if(index===frames.length-1&&iteration<iterations-1)continue;
      const progress=markerProgress(timeline,frame.offset);
      const time=timeline.delay+cycleDuration(timeline)*(iteration+(reversed?1-progress:progress));
      markers.push({offset:frame.offset,time,...(own(frame,'label')?{label:frame.label}:{}),...(iterations>1?{iteration:iteration+1}:{})});
    }
  }
  return markers;
}
const mediaQuery = element => element?.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
// The extra paint budget is shared per document, including all renderer
// mounts and explicit previews. A cancelled/finished animation may be reaped
// synchronously before restart; a paused scrub keeps its reservation.
const documentPaintSlots=new WeakMap();
function reservePaintSlot(doc,device){
  let slots=documentPaintSlots.get(doc);
  if(!slots){slots=new Set();documentPaintSlots.set(doc,slots);}
  for(const entry of slots)if(['idle','finished'].includes(entry.animation?.playState))slots.delete(entry);
  const limit=Object.hasOwn(MOTION_PAINT_BUDGET,device)?MOTION_PAINT_BUDGET[device]:MOTION_PAINT_BUDGET.mobile;
  if(slots.size>=limit)return null;
  const entry={animation:null};slots.add(entry);
  return {attach:animation=>{entry.animation=animation;},release:()=>{slots.delete(entry);if(!slots.size&&documentPaintSlots.get(doc)===slots)documentPaintSlots.delete(doc);}};
}
function gradientPaintPosition(style){
  const image=style.backgroundImage;
  if(typeof image!=='string'||image.length>768||!image.startsWith('linear-gradient(')||!image.endsWith(')')||/url\s*\(|[;\\"']/i.test(image))return null;
  // Match exactly one balanced top-level function; commas inside its color
  // functions are harmless, but a second gradient or image is not eligible.
  let depth=0;for(let i=image.indexOf('(');i<image.length;i++){
    const c=image[i];if(c==='('){if(++depth>4)return null;}else if(c===')'){if(--depth<0||depth===0&&i!==image.length-1)return null;}
  }
  if(depth!==0||!['auto','auto auto','100% 100%'].includes(style.backgroundSize)||style.backgroundAttachment!=='scroll'||style.backgroundBlendMode!=='normal')return null;
  const position=/^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(style.backgroundPosition);
  if(!position)return null;const pair=position.slice(1).map(Number);return pair.every(value=>number(value,0,100))?pair:null;
}
function opaquePaintRgb(style){
  if(style.backgroundImage!=='none'||style.backgroundBlendMode!=='normal'||style.opacity!=='1')return null;
  const match=/^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(style.backgroundColor)||/^rgba\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3}),\s*1(?:\.0+)?\s*\)$/.exec(style.backgroundColor)||/^rgb\(\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s*\/\s*1(?:\.0+)?)?\s*\)$/.exec(style.backgroundColor);
  if(!match)return null;const rgb=match.slice(1).map(Number);return rgb.every(value=>integer(value,0,255))?rgb:null;
}
export function playMotionKeyframes(element, timeline, device='mobile') {
  if (!element?.isConnected || typeof element.animate !== 'function' || authorReducedMotion(element)||mediaQuery(element)?.matches) return null;
  let paintSlot=null;
  try {
    validateMotionTimeline(timeline);
    const doc=element.ownerDocument,win=doc.defaultView;
    const style = win.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    if(timeline.origin){
      // Changing the pivot of an existing transform would shift the resting
      // appearance. Admit only genuinely untransformed, bounded visual boxes.
      // No style mutation; the authored origin returns with the no-fill effect.
      if(style.transform!=='none'||[style.rotate,style.scale,style.translate].some(value=>value&&value!=='none')||
        !['static','relative','absolute'].includes(style.position)||doc.hidden||element.contains(doc.activeElement)||
        !number(element.offsetWidth,1,MOTION_DEPTH_LIMITS.maxDimension)||!number(element.offsetHeight,1,MOTION_DEPTH_LIMITS.maxDimension)||
        !win.CSS?.supports?.('transform-origin',timeline.origin.x+'% '+timeline.origin.y+'%'))return null;
    }
    if(timeline?.depth&&timeline.frames?.some(frame=>frame.tilt!==0)){
      // A one-time layout-size gate prevents projection near the perspective
      // plane. Fixed/sticky and existing 3D compositions remain static.
      if(!['static','relative','absolute'].includes(style.position)||style.transform.startsWith('matrix3d(')||
        !number(element.offsetWidth,1,MOTION_DEPTH_LIMITS.maxDimension)||!number(element.offsetHeight,1,MOTION_DEPTH_LIMITS.maxDimension)||
        Math.max(element.offsetWidth,element.offsetHeight)>timeline.depth.perspective*1.25)return null;
    }
    const gradient=timeline.decoration?.kind==='gradient',gradientPosition=gradient?gradientPaintPosition(style):null,color=timeline.decoration?.kind==='color',backgroundRgb=color?opaquePaintRgb(style):null;
    if(timeline.frames.some(frame=>frame.strength!==0)&&(gradient&&!gradientPosition||color&&!backgroundRgb))return null;
    const frames = motionAnimationFrames(timeline, { opacity: Number(style.opacity), transform: style.transform,intensity:siteMotionFactor(element),gradientPosition,backgroundRgb });
    if(frames.some(frame=>own(frame,'filter')||own(frame,'backgroundSize')||own(frame,'backgroundColor'))){
      // Check both untransformed and painted geometry, including the authored
      // maximum scale. No expensive large-surface filters or overwrite of an
      // existing filter/stacking context. Invalid capabilities remain static.
      const bounds=element.getBoundingClientRect(),scale=Math.max(1,...timeline.frames.map(frame=>frame.scale));
      const width=Math.max(element.offsetWidth,bounds.width)*scale,height=Math.max(element.offsetHeight,bounds.height)*scale;
      if(style.filter!=='none'||!['static','relative','absolute'].includes(style.position)||doc.hidden||element.contains(doc.activeElement)||
        !number(width,1,MOTION_DECORATION_LIMITS.maxDimension)||!number(height,1,MOTION_DECORATION_LIMITS.maxDimension)||width*height>MOTION_DECORATION_LIMITS.maxArea||
        !frames.every(frame=>gradient?win.CSS?.supports?.('background-size',frame.backgroundSize)&&win.CSS?.supports?.('background-position',frame.backgroundPosition):color?win.CSS?.supports?.('background-color',frame.backgroundColor):win.CSS?.supports?.('filter',frame.filter)))return null;
      paintSlot=reservePaintSlot(doc,device);if(!paintSlot)return null;
    }
    if (frames.every(frame => !own(frame, 'opacity') && !own(frame, 'transform')&&!own(frame,'filter')&&!own(frame,'backgroundSize')&&!own(frame,'backgroundColor'))) return null;
    const {iterations,direction}=playbackOf(timeline);
    const animation = element.animate(frames, { duration:cycleDuration(timeline), delay: timeline.delay,
      easing: motionTimelineEasing(timeline),iterations,direction,fill: 'none' });
    if(paintSlot||timeline.origin){
      paintSlot?.attach(animation);
      // The admitted surface must not grow while painted. Observe only the
      // at-most-two admitted elements, not the document or animation frames.
      const media=mediaQuery(element),width=element.offsetWidth,height=element.offsetHeight;
      let observer=null;
      const stop=()=>{try{animation.cancel()}catch{}};
      const hidden=()=>{if(doc.hidden)stop();},focused=event=>{if(element.contains(event.target))stop();},reduced=event=>{if(event.matches)stop();};
      const release=()=>{paintSlot?.release();observer?.disconnect();win.removeEventListener('resize',stop);win.removeEventListener('pagehide',stop);doc.removeEventListener('visibilitychange',hidden);element.removeEventListener('focusin',focused);media?.removeEventListener?.('change',reduced);};
      try{
        animation.finished.then(release,release);
        win.addEventListener('resize',stop,{passive:true});win.addEventListener('pagehide',stop);
        doc.addEventListener('visibilitychange',hidden);element.addEventListener('focusin',focused);media?.addEventListener?.('change',reduced);
        if(typeof win.ResizeObserver==='function'){observer=new win.ResizeObserver(()=>{if(!element.isConnected||element.offsetWidth!==width||element.offsetHeight!==height)stop()});observer.observe(element);}
      }catch{release();stop();return null;}
    }
    return animation;
  } catch { paintSlot?.release();return null; }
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
    animation.currentTime = timeline.delay + activeDuration(timeline) * percent / 100;
    return true;
  } catch { return false; }
}
export function motionKeyframeProgress(animation, timeline) {
  if (!animation || typeof animation.currentTime !== 'number' || !Number.isFinite(animation.currentTime)) return 0;
  try {
    validateMotionTimeline(timeline);
    return Math.max(0, Math.min(100, Math.round((animation.currentTime - timeline.delay) / activeDuration(timeline) * 100)));
  } catch { return 0; }
}

// Scroll progress is anchored to the untransformed *layout* top edge, not
// getBoundingClientRect() of an animated element (which would feed the
// animation's own translate/scale back into the next sample).
export function motionScrollProgress(top, viewportHeight, range) {
  if (!Number.isFinite(top) || !Number.isFinite(viewportHeight) || viewportHeight<=0 || !validScrollRange(range)) return null;
  const start=viewportHeight*range.start/100,end=viewportHeight*range.end/100;
  const progress=(start-top)/(start-end);
  return progress>=0 && progress<=1 ? progress : null;
}
const finite = value => typeof value==='number' && Number.isFinite(value);
const clipping = value => ['hidden','clip','auto','scroll','overlay'].includes(value);
const MAX_LAYOUT_DEPTH=128;
// A per-frame cache shares ancestor styles/positions and reads every layout
// before any animation writes. The offset chain intentionally ignores all CSS
// transforms, including authored transforms. Sticky/fixed contexts have no
// stable viewport-crossing layout anchor and remain static in this mode.
export function measureMotionScrollAnchor(element, doc, win, cache={styles:new Map(),rects:new Map()},stickyRelease=false) {
  if (!element?.isConnected || !doc?.documentElement || !win || element.closest?.('[hidden]')) return null;
  const viewportHeight=doc.documentElement.clientHeight||win.innerHeight,viewportWidth=doc.documentElement.clientWidth||win.innerWidth;
  if (!finite(viewportHeight)||!finite(viewportWidth)||viewportHeight<=0||viewportWidth<=0) return null;
  const scrolling=doc.scrollingElement||doc.documentElement;
  const scrollX=finite(scrolling.scrollLeft)?scrolling.scrollLeft:win.scrollX;
  const scrollY=finite(scrolling.scrollTop)?scrolling.scrollTop:win.scrollY;
  if(!finite(scrollX)||!finite(scrollY))return null;
  const styleOf=node=>{
    if(!cache.styles.has(node))cache.styles.set(node,win.getComputedStyle(node));
    return cache.styles.get(node);
  };
  const rectOf=node=>{
    if(cache.rects.has(node))return cache.rects.get(node);
    let x=0,y=0,cursor=node,seen=new Set();
    while(cursor){
      if(seen.has(cursor)||seen.size>=MAX_LAYOUT_DEPTH||!finite(cursor.offsetLeft)||!finite(cursor.offsetTop)){cache.rects.set(node,null);return null;}
      seen.add(cursor);x+=cursor.offsetLeft;y+=cursor.offsetTop;
      const parent=cursor.offsetParent;
      if(parent){x+=parent.clientLeft||0;y+=parent.clientTop||0;}
      else if(cursor!==doc.body&&cursor!==doc.documentElement){cache.rects.set(node,null);return null;}
      cursor=parent;
    }
    // A scroll container need not be an offsetParent (e.g. position:static).
    // Remove every non-document ancestor scroll once, then viewport scroll.
    seen=new Set();cursor=node.parentElement;
    while(cursor){
      if(seen.has(cursor)||seen.size>=MAX_LAYOUT_DEPTH){cache.rects.set(node,null);return null;}
      seen.add(cursor);
      if(cursor!==scrolling){x-=cursor.scrollLeft||0;y-=cursor.scrollTop||0;}
      cursor=cursor.parentElement;
    }
    x-=scrollX;y-=scrollY;
    const width=node.offsetWidth,height=node.offsetHeight;
    const rect=finite(x)&&finite(y)&&finite(width)&&finite(height)&&width>0&&height>0?{left:x,top:y,right:x+width,bottom:y+height}:null;
    cache.rects.set(node,rect);return rect;
  };
  try{
    const rect=rectOf(element);
    if(!rect||rect.right<=0||rect.left>=viewportWidth||rect.bottom<=0||rect.top>=viewportHeight)return null;
    const elementStyle=styleOf(element);
    if(elementStyle.display==='none'||elementStyle.visibility==='hidden'||elementStyle.visibility==='collapse')return null;
    if(stickyRelease){
      // A native sticky element must be visibly pinned in its ordinary
      // block containing container. Offset geometry ignores the animated
      // transform; never measure the animated bounding rectangle.
      const parent=element.parentElement,stickyTop=Number.parseFloat(elementStyle.top);
      if(!parent||parent===doc.body||parent===doc.documentElement||elementStyle.position!=='sticky'||elementStyle.bottom!=='auto'||
        !/^\d+(?:\.\d+)?px$/.test(elementStyle.top)||!finite(stickyTop)||Math.abs(rect.top-stickyTop)>2||
        Number.parseFloat(elementStyle.marginTop)!==0||Number.parseFloat(elementStyle.marginBottom)!==0)return null;
      const parentStyle=styleOf(parent),parentRect=rectOf(parent);
      if(parentStyle.display!=='block'||!parentRect||parent.clientHeight<=element.offsetHeight)return null;
      let ancestor=parent,seen=new Set();
      while(ancestor){
        if(seen.has(ancestor)||seen.size>=MAX_LAYOUT_DEPTH)return null;seen.add(ancestor);
        const style=styleOf(ancestor);
        if(['fixed','sticky'].includes(style.position)||style.display==='none'||style.transform!=='none'||
          ancestor!==doc.body&&ancestor!==doc.documentElement&&(clipping(style.overflowX)||clipping(style.overflowY)))return null;
        ancestor=ancestor.parentElement;
      }
      const paddingBottom=Number.parseFloat(parentStyle.paddingBottom);
      if(!finite(paddingBottom))return null;
      const gap=parentRect.top+parent.clientTop+parent.clientHeight-paddingBottom-stickyTop-element.offsetHeight;
      if(!finite(gap)||gap<0)return null;
      return {top:gap,viewportHeight};
    }

    let visible={left:Math.max(0,rect.left),top:Math.max(0,rect.top),right:Math.min(viewportWidth,rect.right),bottom:Math.min(viewportHeight,rect.bottom)};
    let cursor=element,seen=new Set();
    while(cursor){
      if(seen.has(cursor)||seen.size>=MAX_LAYOUT_DEPTH)return null;
      seen.add(cursor);
      const style=styleOf(cursor);
      if(style.position==='fixed'||style.position==='sticky'||style.display==='none')return null;
      if(cursor!==element&&cursor!==doc.body&&cursor!==doc.documentElement&&(clipping(style.overflowX)||clipping(style.overflowY))){
        const ancestor=rectOf(cursor);
        if(!ancestor)return null;
        const left=ancestor.left+(cursor.clientLeft||0),top=ancestor.top+(cursor.clientTop||0);
        if(clipping(style.overflowX)){visible.left=Math.max(visible.left,left);visible.right=Math.min(visible.right,left+cursor.clientWidth);}
        if(clipping(style.overflowY)){visible.top=Math.max(visible.top,top);visible.bottom=Math.min(visible.bottom,top+cursor.clientHeight);}
        if(!(visible.right>visible.left&&visible.bottom>visible.top))return null;
      }
      cursor=cursor.parentElement;
    }
    return {top:rect.top,viewportHeight};
  }catch{return null;}
}

// Local native horizontal scroller, not a document scroll-jack. Offset
// geometry is independent of the animated visual transform. Reject ambiguous
// ancestry, RTL, fixed/sticky, or non-scrolling containers instead of guessing.
export function measureHorizontalMotionAnchor(element,doc,win,cache={styles:new Map(),rects:new Map()}){
  if(!element?.isConnected||!doc?.documentElement||!win||element.closest?.('[hidden]'))return null;
  const parent=element.parentElement;
  if(!parent||parent===doc.body||parent===doc.documentElement||element.offsetParent!==parent)return null;
  const styleOf=node=>{if(!cache.styles.has(node))cache.styles.set(node,win.getComputedStyle(node));return cache.styles.get(node)};
  const boundsOf=node=>{if(!cache.rects.has(node))cache.rects.set(node,node.getBoundingClientRect());return cache.rects.get(node)};
  // A separate local cache avoids mixing viewport rects with the absolute
  // offset-chain cache of vertical/sticky scroll targets in the same frame.
  try{
    const ps=styleOf(parent),es=styleOf(element),width=parent.clientWidth,height=parent.clientHeight;
    if(ps.position!=='relative'||!['auto','scroll'].includes(ps.overflowX)||ps.direction!=='ltr'||
      !['static','relative'].includes(es.position)||es.display==='none'||['hidden','collapse'].includes(es.visibility)||
      !number(width,1,10000)||!number(height,1,10000)||!finite(parent.scrollWidth)||parent.scrollWidth<=width+1||
      !number(element.offsetWidth,1,10000)||!number(element.offsetHeight,1,10000)||
      !finite(parent.scrollLeft)||parent.scrollLeft<0||parent.scrollLeft>parent.scrollWidth-width+1||!finite(parent.scrollTop))return null;
    const rect=boundsOf(parent),left=rect.left+parent.clientLeft,top=rect.top+parent.clientTop;
    const x=element.offsetLeft-parent.scrollLeft,y=element.offsetTop-parent.scrollTop;
    if(![left,top,x,y].every(finite))return null;
    let visible={left:Math.max(left,left+x,0),right:Math.min(left+width,left+x+element.offsetWidth,doc.documentElement.clientWidth),
      top:Math.max(top,top+y,0),bottom:Math.min(top+height,top+y+element.offsetHeight,doc.documentElement.clientHeight)};
    let cursor=parent,seen=new Set();
    while(cursor){
      if(seen.has(cursor)||seen.size>=MAX_LAYOUT_DEPTH)return null;seen.add(cursor);
      const style=styleOf(cursor);
      if(['fixed','sticky'].includes(style.position)||style.display==='none'||['hidden','collapse'].includes(style.visibility)||style.direction!=='ltr'||
        style.transform!=='none'||[style.rotate,style.scale,style.translate].some(value=>value&&value!=='none')||cursor.dataset?.motionKeyframes==='1'||style.animationName&&style.animationName!=='none')return null;
      if(cursor!==parent&&cursor!==doc.body&&cursor!==doc.documentElement&&(clipping(style.overflowX)||clipping(style.overflowY))){
        const r=boundsOf(cursor),l=r.left+cursor.clientLeft,t=r.top+cursor.clientTop;
        if(clipping(style.overflowX)){visible.left=Math.max(visible.left,l);visible.right=Math.min(visible.right,l+cursor.clientWidth)}
        if(clipping(style.overflowY)){visible.top=Math.max(visible.top,t);visible.bottom=Math.min(visible.bottom,t+cursor.clientHeight)}
      }
      if(!(visible.right>visible.left&&visible.bottom>visible.top))return null;
      cursor=cursor.parentElement;
    }
    return {top:x,viewportHeight:width};
  }catch{return null;}
}

// Mount only validated published/preview nodes. Entrance triggers remain
// one-shot unless explicitly opted into a bounded viewport replay.
// Scroll-progress samples paused native effects from one bounded
// event-driven frame; no continuous timer, CSS/layout writes or retained fill.
export function mountPublishedMotionKeyframes(root, page, device = 'desktop',registry,physicalDevice=device) {
  if(registry!==undefined&&(!scopeIds(registry).includes(device)||!DEVICES.includes(physicalDevice)))return ()=>{};
  if (!root?.isConnected) return () => {};
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const media = mediaQuery(root);
  const hoverCapability=win?.matchMedia?.('(hover: hover) and (pointer: fine)');
  const active = new Map(), leases=new Map(), pending = new Map(), scrollEntries = new Map(), replayEntries = new Map(), clickEntries=new Map(),hoverEntries=new Map();
  const chain=resolvePageMotionChain(page,device,registry),chainIds=new Set(chain.ids),chainEntries=new Map();
  let observer = null, resizeObserver = null, scrollFrame = null;
  let disposed = false, suspended = false;
  const releaseEffect=animation=>{const release=leases.get(animation);leases.delete(animation);release?.()};
  const cancel = element => {
    pending.delete(element); if(!replayEntries.has(element))observer?.unobserve(element);
    const animation = active.get(element); active.delete(element);releaseEffect(animation);
    try { animation?.cancel(); } catch { /* already stopped */ }
  };
  const cancelEntrance = () => {
    for (const element of [...pending.keys(), ...active.keys()]) cancel(element);
  };
  const cancelScroll = entry => {
    const animation=entry.animation;entry.animation=null;releaseEffect(animation);
    try{animation?.cancel();}catch{}
  };
  const clearScroll = () => {
    if(scrollFrame!==null){win?.cancelAnimationFrame?.(scrollFrame);scrollFrame=null;}
    for(const entry of scrollEntries.values())cancelScroll(entry);
  };
  const stopAll = () => {cancelEntrance();clearScroll();};
  const runnable = () => !disposed&&!suspended&&!authorReducedMotion(root)&&!media?.matches&&!doc.hidden&&root.isConnected;
  const chainVisible=element=>{
    if(element.closest('[hidden],[aria-hidden="true"]')||element.getClientRects?.().length===0)return false;
    try{const css=win?.getComputedStyle?.(element);return !css||!['hidden','collapse'].includes(css.visibility)&&css.display!=='none';}catch{return false;}
  };
  const start = (element, timeline,{allowFocus=false}={}) => {
    pending.delete(element); if(!replayEntries.has(element))observer?.unobserve(element);
    if (!runnable() || !root.contains(element) || (!allowFocus&&element.contains(doc.activeElement)) || !element.isConnected || element.closest('[hidden]') || (chainIds.has(element.dataset.nodeId)&&!chainVisible(element)) || active.has(element)) return false;
    const release=reserveMotionSlot(doc,physicalDevice);if(!release)return false;
    let animation;
    try{animation=playMotionKeyframes(element,timeline,physicalDevice)}catch{release();return false}
    if(!animation){release();return false}
    leases.set(animation,release);
    active.set(element,animation);
    animation.finished.then(() => {
      if (active.get(element) !== animation) return;
      active.delete(element);releaseEffect(animation);
      // Do not retain finished animations or their effect values.
      try { animation.cancel(); } catch { /* no retained effect */ }
      // Only a fulfilled natural native finish releases the next lane.
      // No timer, cancel continuation, saturation retry or synthesized event.
      const index=chain.ids.indexOf(element.dataset.nodeId);
      if(index>=0&&runnable()&&root.contains(element)&&element.isConnected&&chainVisible(element)&&!element.contains(doc.activeElement)&&chainEntries.get(chain.ids[index])?.element===element&&index+1<chain.ids.length){
        const next=chainEntries.get(chain.ids[index+1]);
        if(next&&chainEntries.size===chain.ids.length)start(next.element,next.timeline);
      }
    }, () => { if (active.get(element) === animation) active.delete(element);releaseEffect(animation); });
    return true;
  };
  function sampleScroll(){
    scrollFrame=null;
    if(!runnable()){clearScroll();return;}
    const cache={styles:new Map(),rects:new Map()},horizontalCache={styles:cache.styles,rects:new Map()},samples=[];
    // Read phase: offset geometry is unaffected by any native effect.
    for(const [element,entry] of scrollEntries){
      const anchor=root.contains(element)&&!element.contains(doc.activeElement)&&!entry.failed?(entry.timeline.trigger==='horizontal-progress'?measureHorizontalMotionAnchor(element,doc,win,horizontalCache):measureMotionScrollAnchor(element,doc,win,cache,entry.timeline.trigger==='sticky-release')):null;
      const progress=anchor?motionScrollProgress(anchor.top,anchor.viewportHeight,entry.timeline.scrollRange):null;
      samples.push({element,entry,progress});
    }
    // Effect phase: no layout mutation or unbounded animation retention.
    for(const {element,entry,progress} of samples){
      if(progress===null||progress>=1){cancelScroll(entry);continue;}
      try{
        if(!entry.animation){
          const release=reserveMotionSlot(doc,physicalDevice);if(!release)continue;
          let animation;try{animation=playMotionKeyframes(element,entry.timeline)}catch{release();entry.failed=true;continue}
          if(!animation){release();entry.failed=true;continue;}
          leases.set(animation,release);
          entry.animation=animation;animation.finished?.catch(()=>{if(entry.animation===animation){entry.animation=null;releaseEffect(animation)}});animation.pause();
        }
        entry.animation.currentTime=entry.timeline.duration*progress;
      }catch{cancelScroll(entry);entry.failed=true;}
    }
  }
  function scheduleScroll(){
    if(!scrollEntries.size||!runnable()||scrollFrame!==null||typeof win?.requestAnimationFrame!=='function')return;
    scrollFrame=win.requestAnimationFrame(sampleScroll);
  }
  const onFocus = event => {
    for (const element of [...active.keys(), ...pending.keys()]) if (element.contains(event.target)) cancel(element);
    for(const [element,entry] of scrollEntries)if(element.contains(event.target))cancelScroll(entry);
  };
  const onClick=event=>{
    if(!event.isTrusted||event.button!==0||!runnable())return;
    const element=event.target?.closest?.('button,a[href]');
    const timeline=clickEntries.get(element);
    if(!timeline||!root.contains(element)||element.matches('button:disabled,[aria-disabled="true"],[aria-hidden="true"]')||element.closest('[hidden],[aria-hidden="true"]')||active.has(element))return;
    // The browser's actual activation owns navigation, Page Action and focus.
    // Never preventDefault, synthesize clicks or delay the native action.
    start(element,timeline,{allowFocus:true});
  };
  const cancelHover=()=>{for(const element of hoverEntries.keys())if(active.has(element))cancel(element);};
  const onHoverEnter=event=>{
    const element=event.target,entry=hoverEntries.get(element);
    if(!entry||!event.isTrusted||event.isPrimary===false||event.pointerType!=='mouse'||event.buttons!==0||!hoverCapability?.matches||!runnable()||!chainVisible(element)||element.matches('button:disabled,[aria-disabled="true"]')||element.closest('[hidden],[aria-hidden="true"]'))return;
    // Native boundary events only; no pointer-move tracking, no delayed retry.
    const time=win?.performance?.now();
    if(!Number.isFinite(time)||entry.starts>=MOTION_HOVER_LIMITS.maxStarts||time-entry.lastStart<MOTION_HOVER_LIMITS.minInterval)return;
    if(start(element,entry.timeline)){entry.starts++;entry.lastStart=time;}
  };
  const onHoverLeave=event=>{if(event.isTrusted&&event.pointerType==='mouse'&&hoverEntries.has(event.target))cancel(event.target);};
  const onHoverCancel=event=>{if(event.isTrusted)cancelHover();};
  const onHoverCapability=event=>{if(!event.matches)cancelHover();};
  const onBlur = () => scheduleScroll();
  const onMedia = event => { if (event.matches) stopAll();else scheduleScroll(); };
  const onVisibility = () => { if (doc.hidden) stopAll();else scheduleScroll(); };
  const onPageHide = () => {suspended=true;stopAll();};
  const onPageShow = () => {suspended=false;scheduleScroll();};
  media?.addEventListener?.('change', onMedia);
  root.addEventListener('focusin', onFocus);
  doc.addEventListener('visibilitychange', onVisibility);
  const canObserve = typeof win?.IntersectionObserver === 'function';
  if (canObserve) {
    try { observer = new win.IntersectionObserver(entries => {
      if(disposed)return;
      for (const entry of entries) {
        const replay=replayEntries.get(entry.target);
        if(!replay){
          if(entry.isIntersecting&&pending.has(entry.target))start(entry.target,pending.get(entry.target));
          continue;
        }
        // Observe true outside-to-inside crossings; repeated notifications,
        // preference recovery and focus release do not replay a visible node.
        if(!entry.isIntersecting){replay.inside=false;cancel(entry.target);continue;}
        if(replay.inside)continue;
        replay.inside=true;
        // Native IntersectionObserver timestamps are monotonic within the
        // document. Enforce a cooldown and a per-mount finite start budget.
        const time=entry.time;
        if(!runnable()||!Number.isFinite(time)||time<0||replay.starts>=MOTION_REPLAY_LIMITS.maxStarts||
          time-replay.lastStart<Math.max(MOTION_REPLAY_LIMITS.minInterval,replay.timeline.delay+activeDuration(replay.timeline)))continue;
        if(start(entry.target,replay.timeline)){replay.starts++;replay.lastStart=time;}
      }
    }, { threshold: 0 }); } catch { observer=null; }
  }
  let count = 0;
  for (const element of root.querySelectorAll('.visual-editor-node[data-node-id], .creator-node[data-node-id]')) {
    const id = element.dataset.nodeId;
    const node = own(page?.nodes || {}, id) ? page.nodes[id] : null;
    const { timeline } = resolveMotionKeyframes(node, device,registry);
    if (!timeline || ++count > MOTION_KEYFRAME_LIMITS.maxNodes) continue;
    // Marker may also be emitted at initial HTML render, preventing the
    // legacy CSS preset and custom animation from playing simultaneously.
    element.dataset.motionKeyframes = '1';
    // Malformed legacy chain data must not start unintended independent effects.
    if(!chain.valid)continue;
    if(chainIds.has(id)){
      if(chainEntries.has(id))chainEntries.set(id,null);
      else chainEntries.set(id,{element,timeline});
      continue;
    }
    if(timeline.trigger==='on-click'){
      if(isClickMotionNode(node)&&node.accessibility?.decorative!==true&&element.matches('button,a[href]')&&
        motionTimelineTracks(timeline).some(track=>timeline.frames.some(frame=>frame[track.key]!==track.neutral)))clickEntries.set(element,timeline);
    }else if(timeline.trigger==='on-hover'){
      if(isHoverMotionNode(node)&&chainEffect(timeline))hoverEntries.set(element,{timeline:clone(timeline),starts:0,lastStart:-Infinity});
    }else if(isScrollMotionTrigger(timeline.trigger)){
      const effect=motionTimelineTracks(timeline).some(track=>timeline.frames.some(frame=>frame[track.key]!==track.neutral));
      if(effect)scrollEntries.set(element,{timeline:clone(timeline),animation:null,failed:false});
    }else if(timeline.trigger==='in-view-replay'){
      // Without a native observer, leave replay targets static; no scroll
      // polling or implicit on-load substitute.
      if(observer&&motionTimelineTracks(timeline).some(track=>timeline.frames.some(frame=>frame[track.key]!==track.neutral))){
        replayEntries.set(element,{timeline:clone(timeline),inside:false,starts:0,lastStart:-Infinity});observer.observe(element);
      }
    }else if(runnable()){
      if (timeline.trigger === 'in-view' && observer) { pending.set(element, timeline); observer.observe(element); }
      else start(element, timeline);
    }
  }
  if(chain.ids.length&&chainEntries.size===chain.ids.length&&chain.ids.every(id=>chainEntries.get(id))&&runnable()){
    const first=chainEntries.get(chain.ids[0]);
    if(first.timeline.trigger==='in-view'){
      if(observer){pending.set(first.element,first.timeline);observer.observe(first.element);}
    }else start(first.element,first.timeline);
  }
  // Exactly one scroll/resize frame lane per mounted page/shell, no timers.
  // Capturing scroll also handles nested native scroll containers.
  if(clickEntries.size)root.addEventListener('click',onClick);
  if(hoverEntries.size){
    root.addEventListener('pointerenter',onHoverEnter,true);root.addEventListener('pointerleave',onHoverLeave,true);root.addEventListener('pointercancel',onHoverCancel,true);
    hoverCapability?.addEventListener?.('change',onHoverCapability);win?.addEventListener?.('resize',cancelHover,{passive:true});
  }
  if(scrollEntries.size||replayEntries.size||clickEntries.size||hoverEntries.size||pending.size||active.size){
    win?.addEventListener?.('pagehide',onPageHide);
    win?.addEventListener?.('pageshow',onPageShow);
  }
  if(scrollEntries.size){
    win?.addEventListener?.('scroll',scheduleScroll,{passive:true,capture:true});
    win?.addEventListener?.('resize',scheduleScroll,{passive:true});
    root.addEventListener('focusout',onBlur);
    root.addEventListener('load',scheduleScroll,true);
    if(typeof win?.ResizeObserver==='function'){
      try{resizeObserver=new win.ResizeObserver(scheduleScroll);resizeObserver.observe(root);for(const [element,entry] of scrollEntries){resizeObserver.observe(element);if(entry.timeline.trigger==='horizontal-progress'&&element.parentElement)resizeObserver.observe(element.parentElement);}}catch{resizeObserver?.disconnect();resizeObserver=null;}
    }
    scheduleScroll();
  }
  return () => {
    disposed = true; stopAll(); observer?.disconnect();resizeObserver?.disconnect();scrollEntries.clear();replayEntries.clear();clickEntries.clear();hoverEntries.clear();
    root.removeEventListener('pointerenter',onHoverEnter,true);root.removeEventListener('pointerleave',onHoverLeave,true);root.removeEventListener('pointercancel',onHoverCancel,true);
    hoverCapability?.removeEventListener?.('change',onHoverCapability);win?.removeEventListener?.('resize',cancelHover);
    media?.removeEventListener?.('change', onMedia);
    root.removeEventListener('focusin', onFocus);root.removeEventListener('click',onClick);
    root.removeEventListener('focusout',onBlur);root.removeEventListener('load',scheduleScroll,true);
    doc.removeEventListener('visibilitychange', onVisibility);
    win?.removeEventListener?.('scroll',scheduleScroll,true);
    win?.removeEventListener?.('resize',scheduleScroll);
    win?.removeEventListener?.('pagehide',onPageHide);win?.removeEventListener?.('pageshow',onPageShow);
  };
}
