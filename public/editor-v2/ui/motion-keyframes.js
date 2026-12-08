import { defaultMotionKeyframes, MOTION_KEYFRAME_EASINGS, MOTION_KEYFRAME_LIMITS, MOTION_KEYFRAME_TRACKS, MOTION_SCROLL_RANGE_DEFAULTS, MOTION_SCROLL_MIN_SPAN, MOTION_SCROLL_MIN_OPACITY, MOTION_CURVE_DEFAULTS, MOTION_REPLAY_LIMITS, MOTION_MAX_ITERATIONS, MOTION_PLAYBACK_DIRECTIONS,
  canEditMotionFrame, editMotionFrame, motionKeyframeProgress, resolveMotionKeyframes, validateMotionKeyframes, validateMotionTimeline } from '../core/motion-keyframes.js?v=20261208-editor-d-next-v1';

const DEVICE_LABELS = { desktop: 'Asztali', tablet: 'Tablet', mobile: 'Mobil' };
const EASING_LABELS = { linear: 'Egyenletes', ease: 'Lágy', 'ease-in': 'Lassan indul', 'ease-out': 'Lassan érkezik',
  'ease-in-out': 'Lágy indulás és érkezés', 'cubic-bezier(0.22,1,0.36,1)': 'Határozott érkezés', custom: 'Egyéni Bézier-görbe' };
const DIRECTION_LABELS={normal:'Előre',reverse:'Visszafelé',alternate:'Oda-vissza · előre indul', 'alternate-reverse':'Oda-vissza · visszafelé indul'};
const deviceLabel = value => DEVICE_LABELS[value] || value;
const create = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function action(label, key, handler, disabled) {
  const button = create('button', label, 'secondary-action');
  button.type = 'button'; button.dataset.motionKeyframesAction = key;
  button.disabled = Boolean(disabled); button.onclick = handler;
  return button;
}
function field(label, input, key) {
  const wrapper = create('label', '', 'motion-keyframes-field');
  wrapper.append(create('span', label), input);
  input.dataset.motionKeyframeField = key;
  return wrapper;
}
function numeric(value, min, max, step = 1, disabled = false) {
  const input = create('input');
  input.type = 'number'; input.min = String(min); input.max = String(max); input.step = String(step);
  input.value = String(value); input.disabled = Boolean(disabled); input.required = true;
  return input;
}
function select(options, current, disabled) {
  const input = create('select'); input.disabled = Boolean(disabled);
  for (const [value, label] of options) { const opt = create('option', label); opt.value = value; input.append(opt); }
  input.value = current;
  return input;
}
// The graph is visual only; all values are accessible via labelled native
// numeric fields. Only known numeric coordinates become SVG attributes. The
// same control is rendered for the global default and each optional segment.
function curveControls(value,disabled,{segmentIndex=null}={}){
  const perSegment=Number.isInteger(segmentIndex),prefix=perSegment?'segmentCurve':'curve';
  const panel=create('section','','motion-keyframes-body');
  panel.dataset[perSegment?'motionSegmentCurvePanel':'motionCurvePanel']='1';
  panel.setAttribute('aria-label',perSegment?`${segmentIndex+1}. szegmens Bézier-görbéje`:'Egyéni időzítési görbe');
  panel.append(create('p','Bézier vezérlőpontok: az X az idő, az Y a haladás. Négy 0–1 közötti szám, túllendülés és kód nélkül.','content-field-help'));
  const fields=create('div','','motion-keyframes-timing'),inputs={};
  for(const key of ['x1','y1','x2','y2']){
    const input=numeric(value?.[key]??MOTION_CURVE_DEFAULTS[key],0,1,.01,disabled);inputs[key]=input;
    if(perSegment)input.setAttribute('aria-label',`${segmentIndex+1}. szegmens Bézier · ${key.toUpperCase()}`);
    fields.append(field('Bézier · '+key.toUpperCase(),input,prefix+key.toUpperCase()));
  }
  const read=()=>Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.valueAsNumber]));
  const svg=(tag,attrs)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));return el;};
  const graph=svg('svg',{viewBox:'0 0 120 120',width:'100%',height:112,'aria-hidden':'true',focusable:'false'});
  graph.dataset[perSegment?'motionSegmentCurveGraph':'motionCurveGraph']='1';
  graph.append(svg('rect',{x:10,y:10,width:100,height:100,fill:'none',stroke:'currentColor','stroke-opacity':'.25'}),svg('path',{d:'M 10 110 L 110 10',fill:'none',stroke:'currentColor','stroke-dasharray':'3 3','stroke-opacity':'.35'}));
  const path=svg('path',{fill:'none',stroke:'currentColor','stroke-width':2}),handles=svg('path',{fill:'none',stroke:'currentColor','stroke-opacity':'.55'}),
    pointA=svg('circle',{r:3,fill:'currentColor'}),pointB=svg('circle',{r:3,fill:'currentColor'});
  graph.append(handles,path,pointA,pointB);panel.append(fields,graph);
  function sync(custom){
    panel.hidden=!custom;panel.style.display=custom?'':'none';
    for(const input of Object.values(inputs))input.disabled=disabled||!custom;
    if(!custom)return;
    const curve=read(),valid=Object.values(curve).every(value=>Number.isFinite(value)&&value>=0&&value<=1);
    for(const el of [path,handles,pointA,pointB])el.setAttribute('visibility',valid?'visible':'hidden');
    if(!valid)return;
    const a=[10+100*curve.x1,110-100*curve.y1],b=[10+100*curve.x2,110-100*curve.y2];
    path.setAttribute('d',`M 10 110 C ${a[0]} ${a[1]}, ${b[0]} ${b[1]}, 110 10`);
    handles.setAttribute('d',`M 10 110 L ${a[0]} ${a[1]} M 110 10 L ${b[0]} ${b[1]}`);
    pointA.setAttribute('cx',String(a[0]));pointA.setAttribute('cy',String(a[1]));pointB.setAttribute('cx',String(b[0]));pointB.setAttribute('cy',String(b[1]));
  }
  return {element:panel,read,sync};
}
// A native range remains keyboard- and touch-operable without pointer-only
// drag handling. It is only shown for a validated, applied custom timeline.
export function renderMotionScrubControl(onSeek) {
  const wrapper = create('label', '', 'motion-keyframes-scrub motion-keyframes-field');
  wrapper.dataset.motionKeyframeScrub = '1'; wrapper.hidden = true;
  const input = numeric(0, 0, 100, 1, true); input.type = 'range';
  input.dataset.motionPreviewAction = 'scrub'; input.setAttribute('aria-label', 'Idővonal pozíciója');
  const output = create('span', '0%'); output.dataset.motionPreviewProgress = '1'; output.setAttribute('aria-hidden', 'true');
  input.oninput = () => { if (!input.disabled) onSeek?.(input.valueAsNumber); };
  wrapper.append(create('span', 'Idővonal pozíciója · %'), input, output);
  return wrapper;
}
export function syncMotionScrubControl(controls, timeline, animation, allowed) {
  const wrapper = controls?.querySelector('[data-motion-keyframe-scrub]'); if (!wrapper) return;
  wrapper.hidden = !timeline;
  const input = wrapper.querySelector('input'), output = wrapper.querySelector('[data-motion-preview-progress]');
  const progress = timeline ? motionKeyframeProgress(animation, timeline) : 0;
  input.disabled = !timeline || !allowed;
  if (input.valueAsNumber !== progress) input.value = String(progress);
  if (output.textContent !== `${progress}%`) output.textContent = `${progress}%`;
}

const SOURCE_LABEL = (resolved, device) => resolved.source ?
  `${deviceLabel(device)} · ${resolved.inherited ? `örökölt innen: ${deviceLabel(resolved.source)}` : 'saját beállítás'}${resolved.timeline ? '' : ' · kikapcsolva'}` :
  `${deviceLabel(device)} · nincs egyéni idővonal`;

// Draft values are local to this panel until the explicit Apply button runs a
// single undoable Page Model command (never direct model mutations). Timing
// preview is the existing selected-node Motion preview after applying.
export function renderMotionKeyframesInspector(node, device, { onSet, locked = false } = {}) {
  const panel = create('section', '', 'motion-keyframes-inspector');
  panel.dataset.motionKeyframesInspector = '1';
  const heading = create('h3', 'Egyéni kulcskockák');
  panel.setAttribute('aria-label', heading.textContent);
  const resolved = resolveMotionKeyframes(node, device);
  const source = create('p', SOURCE_LABEL(resolved, device), 'motion-keyframes-source');
  source.dataset.motionKeyframesSource = '1';
  panel.append(heading, source, create('p', 'Legfeljebb 8 kulcskocka, 5 egyidejű sáv. A 100%-os állapot mindig visszatér az elem eredeti stílusához. Az egyéni idővonal az előre beállított belépő animáció helyett fut; a szegmensgörbe és az ismétlés is csak alkalmazás után lép életbe.', 'content-field-help'));
  let invalid = false;
  try { validateMotionKeyframes(node); } catch { invalid = true; }
  if (invalid) panel.append(create('p', 'A tárolt idővonal hibás. Nem fut le; hozz létre újat vagy töröld a beállítást.', 'property-validation'));
  const status = create('p', '', 'motion-keyframes-status');
  status.dataset.motionKeyframesStatus = '1'; status.setAttribute('role', 'status');
  const report = (message, error = false) => { status.textContent = message; status.classList.toggle('property-validation', error); };
  const controls = create('div', '', 'motion-keyframes-actions');
  const body = create('div', '', 'motion-keyframes-body');
  panel.append(controls, body, status);
  let draft = resolved.timeline ? structuredClone(resolved.timeline) : null;
  const commit = value => {
    try { onSet?.(value); }
    catch (error) { report(error?.message || 'Nem menthető az idővonal.', true); }
  };
  const disabled = locked || typeof onSet !== 'function';
  controls.append(action('Új idővonal', 'new', () => {
    draft = defaultMotionKeyframes(); draw(); report('Új, még nem alkalmazott idővonal.');
  }, disabled), action('Kikapcsolás ezen az eszközön', 'off', () => commit(null), disabled),
  action('Öröklés visszaállítása', 'reset', () => commit(undefined), disabled));
  if (locked) panel.append(create('p', 'A zárolt elem mozgása nem szerkeszthető.', 'content-field-help'));

  function draw() {
    body.replaceChildren();
    if (!draft) return;
    const timing = create('div', '', 'motion-keyframes-timing');
    const trigger = select([['on-load', 'Egyszer, betöltéskor'], ['in-view', 'Egyszer, láthatóvá váláskor'], ['in-view-replay', 'Ismét, visszagörgetéskor'], ['scroll-progress', 'Görgetési pozícióhoz kötve']], draft.trigger, disabled);
    const duration = numeric(draft.duration, MOTION_KEYFRAME_LIMITS.minDuration, MOTION_KEYFRAME_LIMITS.maxDuration, 1, disabled);
    const delay = numeric(draft.delay, 0, MOTION_KEYFRAME_LIMITS.maxDelay, 1, disabled);
    const easing = select(MOTION_KEYFRAME_EASINGS.map(value => [value, EASING_LABELS[value]]), draft.easing, disabled);
    const iterations=select(Array.from({length:MOTION_MAX_ITERATIONS},(_,i)=>[String(i+1),`${i+1}×`]),String(draft.playback?.iterations??1),disabled);
    const direction=select(MOTION_PLAYBACK_DIRECTIONS.map(value=>[value,DIRECTION_LABELS[value]]),draft.playback?.direction??'normal',disabled);
    const iterationsField=field('Lejátszások száma',iterations,'iterations'),directionField=field('Lejátszás iránya',direction,'direction');
    const playbackHelp=create('p','','content-field-help');playbackHelp.dataset.motionPlaybackHelp='1';
    const segmentHelp=create('p','','content-field-help');segmentHelp.dataset.motionSegmentHelp='1';
    const durationField=field('Időtartam · ms', duration, 'duration'),delayField=field('Késleltetés · ms', delay, 'delay');
    const start=numeric(draft.scrollRange?.start??MOTION_SCROLL_RANGE_DEFAULTS.start,0,100,1,disabled),
      end=numeric(draft.scrollRange?.end??MOTION_SCROLL_RANGE_DEFAULTS.end,0,100,1,disabled);
    const startField=field('Görgetés kezdete · nézet %',start,'scrollStart'),endField=field('Görgetés vége · nézet %',end,'scrollEnd');
    const scrollHelp=create('p','Az elem elrendezési felső éle halad át a nézet tetejétől mért kezdő és végső ponton (0–100%, legalább '+MOTION_SCROLL_MIN_SPAN+' százalékpont különbség). A tartományon kívül vagy fókuszban álló az elem; a görgetés visszafelé is követhető. A ms érték csak a külön indított szerkesztői előnézet időtartama, nincs késleltetés. Rögzített vagy sticky környezetben statikus marad. A görgetési átlátszóság legalább 0,25×, hogy tartalom ne váljon teljesen láthatatlanná egy megtartott görgetési pozíción.','content-field-help');
    scrollHelp.dataset.motionScrollHelp='1';
    timing.append(field('Indítás', trigger, 'trigger'), durationField,delayField, field('Időzítési görbe', easing, 'easing'),startField,endField,iterationsField,directionField);
    const replayHelp=create('p','Újra lejátszható, ha az elem elhagyta a nézetet, majd ismét láthatóvá válik. Legalább '+MOTION_REPLAY_LIMITS.minInterval/1000+' másodperc a két indítás között, egy oldalra betöltve legfeljebb '+MOTION_REPLAY_LIMITS.maxStarts+' indítás. Fókuszban, rejtett lapon és csökkentett mozgásnál nincs automatikus animáció.','content-field-help');
    replayHelp.dataset.motionReplayHelp='1';
    const curve=curveControls(draft.curve,disabled);
    body.append(timing,scrollHelp,replayHelp,playbackHelp,curve.element,segmentHelp);
    const syncCurve=()=>curve.sync(easing.value==='custom');
    syncCurve();
    let scrollMode=draft.trigger==='scroll-progress',legacyDelay=scrollMode?0:draft.delay;
    const opacityInputs=[];
    const syncTrigger=()=>{
      const nextScroll=trigger.value==='scroll-progress';
      if(nextScroll&&!scrollMode){legacyDelay=delay.valueAsNumber;delay.value='0';}
      else if(!nextScroll&&scrollMode)delay.value=String(Number.isFinite(legacyDelay)?legacyDelay:0);
      scrollMode=nextScroll;
      delay.disabled=disabled||scrollMode;start.disabled=disabled||!scrollMode;end.disabled=disabled||!scrollMode;iterations.disabled=disabled||scrollMode;direction.disabled=disabled||scrollMode;
      for(const input of opacityInputs)input.min=String(scrollMode?MOTION_SCROLL_MIN_OPACITY:0);
      durationField.firstElementChild.textContent=scrollMode?'Előnézet időtartama · ms':'Egy lejátszás · ms';
      for(const field of [startField,endField,scrollHelp]){field.hidden=!scrollMode;field.style.display=scrollMode?'':'none';}
      for(const field of [iterationsField,directionField,playbackHelp]){field.hidden=scrollMode;field.style.display=scrollMode?'none':'';}
      replayHelp.hidden=trigger.value!=='in-view-replay';replayHelp.style.display=replayHelp.hidden?'none':'';
    };
    syncTrigger();
    const timeline = create('div', '', 'motion-keyframes-timeline');
    timeline.setAttribute('aria-hidden', 'true');
    const strip = create('div', '', 'motion-keyframes-strip');
    const scale = create('div', '', 'motion-keyframes-scale'); scale.append(create('span', '0%'), create('span', '50%'), create('span', '100%'));
    timeline.append(strip, scale); body.append(timeline);
    const rows = [], frameActions = [], segmentControls=[];
    const frames = create('ol', '', 'motion-keyframes-frames');
    const refreshMarkers = () => {
      strip.replaceChildren();
      for (const row of rows) {
        const offset = row.offset.valueAsNumber;
        if (!Number.isFinite(offset) || offset < 0 || offset > 100) continue;
        const marker = create('span', '', 'motion-keyframes-marker');
        marker.style.left = `${offset}%`; marker.title = `${offset}%`;
        strip.append(marker);
      }
    };
    const read = () => {
      const scroll=trigger.value==='scroll-progress',count=Number(iterations.value),playDirection=direction.value;
      return {trigger:trigger.value,duration:duration.valueAsNumber,delay:scroll?0:delay.valueAsNumber,
        ...(scroll?{scrollRange:{start:start.valueAsNumber,end:end.valueAsNumber}}:{}),easing:easing.value,
        ...(easing.value==='custom'?{curve:curve.read()}:{}),
        ...(!scroll&&(count!==1||playDirection!=='normal')?{playback:{iterations:count,direction:playDirection}}:{}),
        frames:rows.map(row=>({offset:row.offset.valueAsNumber,
          ...Object.fromEntries(MOTION_KEYFRAME_TRACKS.map(track=>[track.key,row[track.key].valueAsNumber])),
          ...(row.segment&&row.segment.value!=='inherit'?{segment:{easing:row.segment.value,...(row.segment.value==='custom'?{curve:row.segmentCurve.read()}:{})}}:{})}))};
    };
    const readValidated = () => {
      const next = read();
      validateMotionTimeline(next);
      return next;
    };
    const refreshActions = () => {
      const current = read();
      for (const { button, operation, index } of frameActions) button.disabled = disabled || !canEditMotionFrame(current, operation, index);
    };
    const syncOptions=()=>{
      syncCurve();
      for(const row of segmentControls)row.segmentCurve.sync(row.segment.value==='custom');
      const perSegment=segmentControls.some(row=>row.segment.value!=='inherit');
      segmentHelp.textContent=perSegment?'Szegmensmód: a teljes időtengely egyenletes, minden köztes szakasz egyetlen görbét kap. Az örökölt szegmensek a fenti alapértelmezett görbét használják.':'Az alapértelmezett görbe a teljes idővonalat vezérli. Egy kockából a következőbe külön szegmensgörbét is választhatsz.';
      const total=duration.valueAsNumber*Number(iterations.value);
      playbackHelp.textContent=`Összes mozgási idő: ${Number.isFinite(total)?total+' ms':'—'}. Legfeljebb 4 lejátszás és 2000 ms összesen, végtelen ismétlés nélkül. Ha a lejátszás 0%-nál végződik, a kezdő állapotnak is semlegesnek kell lennie.`;
      playbackHelp.classList.toggle('property-validation',!scrollMode&&(!Number.isFinite(total)||total>MOTION_KEYFRAME_LIMITS.maxDuration));
    };
    const changed = () => {syncOptions();refreshMarkers(); refreshActions(); report('Nem alkalmazott módosítások.'); };
    const edit = (operation, index) => {
      try {
        const result = editMotionFrame(readValidated(), operation, index);
        if (!result) throw new Error('Ez a művelet a kiválasztott kulcskockán nem végezhető el.');
        draft = result.timeline; draw(); report('Nem alkalmazott módosítások.');
        const target = body.querySelector(`[data-motion-keyframe-index="${result.index}"] [data-motion-keyframe-field="offset"]:not(:disabled)`);
        (target || body.querySelector('[data-motion-keyframes-action="add"]:not(:disabled)') || body.querySelector('[data-motion-keyframes-action="apply"]'))?.focus({ preventScroll: true });
      } catch (error) { report(error.message, true); }
    };
    const frameAction = (label, operation, index, key = operation) => {
      const button = action(label, key, () => edit(operation, index), disabled || !canEditMotionFrame(draft, operation, index));
      if (Number.isInteger(index)) button.setAttribute('aria-label', `${index + 1}. kulcskocka: ${label}`);
      frameActions.push({ button, operation, index }); return button;
    };
    body.oninput = changed;
    trigger.onchange=()=>{syncTrigger();changed();};easing.onchange=changed;
    for (const [index, frame] of draft.frames.entries()) {
      const first = index === 0, last = index === draft.frames.length - 1;
      const item = create('li', '', 'motion-keyframes-frame'); item.dataset.motionKeyframeIndex = String(index);
      const headline = create('div', '', 'motion-keyframes-frame-heading');
      headline.append(create('strong', first ? 'Kezdő állapot' : last ? 'Eredeti állapot' : `Kulcskocka ${index + 1}`));
      const offset = numeric(frame.offset, first ? 0 : last ? 100 : 1, first ? 0 : last ? 100 : 99, 1, disabled || first || last);
      const row = { offset }; rows.push(row);
      headline.append(field('Idővonal · %', offset, 'offset'));
      if (!first && !last) {
        const remove = frameAction('Törlés', 'remove', index);
        remove.setAttribute('aria-label', `${index + 1}. kulcskocka törlése`); headline.append(remove);
      }
      item.append(headline);
      const tracks = create('div', '', 'motion-keyframes-tracks');
      for (const track of MOTION_KEYFRAME_TRACKS) {
        const input = numeric(frame[track.key], scrollMode&&track.key==='opacity'?MOTION_SCROLL_MIN_OPACITY:track.min, track.max, track.step, disabled || last);
        if(track.key==='opacity')opacityInputs.push(input);
        row[track.key] = input;
        tracks.append(field(track.label, input, track.key));
      }
      item.append(tracks);
      if (!last) {
        const segment=select([['inherit','Alapértelmezett görbe'],...MOTION_KEYFRAME_EASINGS.map(value=>[value,EASING_LABELS[value]])],frame.segment?.easing??'inherit',disabled);
        segment.setAttribute('aria-label',`${index+1}. kulcskockából a következőbe · időzítési görbe`);
        row.segment=segment;row.segmentCurve=curveControls(frame.segment?.curve,disabled,{segmentIndex:index});
        segmentControls.push(row);
        item.append(field('Görbe a következő kockához',segment,'segmentEasing'),row.segmentCurve.element);
        segment.onchange=changed;
        const tools = create('div', '', 'motion-keyframes-actions');
        tools.append(frameAction('Beszúrás utána', 'insert-after', index), frameAction('Másolat utána', 'duplicate-after', index));
        if (!first) tools.append(frameAction('Korábbra', 'earlier', index), frameAction('Későbbre', 'later', index));
        item.append(tools);
      }
      frames.append(item);
    }
    body.append(frames); syncOptions();refreshMarkers();
    const editActions = create('div', '', 'motion-keyframes-actions');
    editActions.append(frameAction('+ Kulcskocka', 'insert-largest', undefined, 'add'), action('Idővonal alkalmazása', 'apply', () => {
      try { commit(readValidated()); }
      catch (error) { report(error.message, true); }
    }, disabled));
    refreshActions();
    body.append(editActions, create('p', 'Alkalmazás után az Animáció előnézetében lejátszható, szüneteltethető és az idővonal csúszkájával pozicionálható. Az alkalmazás a tervet módosítja, a Mentés külön művelet. A csökkentett mozgás beállításakor az eredeti állapot látható.', 'content-field-help'));
  }
  draw();
  return panel;
}
