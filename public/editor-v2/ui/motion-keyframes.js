import {renderNamedMotionPresetLibrary} from './named-motion-presets.js?v=20261229-named-preset-duplicate-v1&yts=L&authored-breakpoints=v1';
import {isMotionTrackAllowed} from '../core/motion-capabilities.js?v=20261229-motion-capability-properties-v1&schedule=day-layout-v1&yts=L';
import { defaultMotionKeyframes, defaultClickMotionKeyframes, defaultHoverMotionKeyframes, isHoverMotionNode, isPointerFeedbackTrigger, MOTION_HOVER_LIMITS, isClickMotionNode, isStickyMotionNode, isHorizontalMotionNode, isScrollMotionTrigger, MOTION_CLICK_LIMITS, MOTION_KEYFRAME_EASINGS, MOTION_KEYFRAME_LIMITS, motionTimelineTracks, MOTION_DEPTH_LIMITS, isDepthMotionNode, isDepthMotionTrigger, isOriginMotionNode, isOriginMotionTrigger, setMotionTimelineDepth, MOTION_DECORATION_LIMITS, isDecorationMotionNode, isDecorationMotionTrigger, setMotionTimelineDecoration, MOTION_SCROLL_RANGE_DEFAULTS, MOTION_SCROLL_MIN_SPAN, MOTION_SCROLL_MIN_OPACITY, MOTION_CURVE_DEFAULTS, MOTION_REPLAY_LIMITS, MOTION_MAX_ITERATIONS, MOTION_PLAYBACK_DIRECTIONS, MOTION_PLAYBACK_SPEEDS, MOTION_CUE_MAX_CHARS,
  MOTION_TIMELINE_PRESET_CATEGORIES, listMotionTimelinePresets, getMotionTimelinePreset, playMotionKeyframes, motionActiveDuration, MOTION_TIMELINE_TRANSFER_MAX_CHARS, exportMotionTimelinePreset, importMotionTimelinePreset, canEditMotionFrame, editMotionFrame, motionFrameOffsetBounds, retimeMotionFrame, motionFrameBatchOffsetBounds, editMotionFrameBatch, motionKeyframeProgress, resolveMotionKeyframes, validateMotionKeyframes, validateMotionTimeline } from '../core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';

const DEVICE_LABELS = { desktop: 'Asztali', tablet: 'Tablet', mobile: 'Mobil' };
const EASING_LABELS = { linear: 'Egyenletes', ease: 'Lágy', 'ease-in': 'Lassan indul', 'ease-out': 'Lassan érkezik',
  'ease-in-out': 'Lágy indulás és érkezés', 'cubic-bezier(0.22,1,0.36,1)': 'Határozott érkezés', custom: 'Egyéni Bézier-görbe', 'spring-soft':'Csillapított rugó · lágy', 'spring-firm':'Csillapított rugó · határozott', 'spring-snap':'Csillapított rugó · gyors' };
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
// Bounded factory gallery: search and selection never touch the Page Model.
// The only animated target is a miniature non-interactive sample. One native
// effect may run at a time; it is released on completion, close/filter, live
// reduction, hidden document/pagehide or Inspector removal.
function createMotionFactoryGallery({panel,disabled,onLoad,allowDepth,allowHover,allowDecoration,allowGradient}){
  const gallery=create('details','','motion-factory-gallery');gallery.dataset.motionFactoryGallery='1';
  gallery.append(create('summary','Kulcskockás minták'));
  const content=create('div','','motion-factory-content');
  content.append(create('p','Gyári, szerkeszthető idővonalak. Az előnézet csak a lenti mintát mozgatja. A kiválasztott minta a helyi idővonalat cseréli le, és az alkalmazásig nem módosítja az oldalt. A görgetéshez kötött minták itt egyszeri időalapú bemutatót kapnak.','content-field-help'));
  const query=create('input');query.type='search';query.maxLength=100;query.placeholder='pl. pulzus, fade, scroll';query.disabled=disabled;
  const category=select([['all','Minden kategória'],...MOTION_TIMELINE_PRESET_CATEGORIES.map(item=>[item.id,item.label])],'all',disabled);
  const results=create('select');results.disabled=disabled;
  const info=create('p','','content-field-help');info.dataset.motionPresetInfo='1';
  const stage=create('div','','motion-factory-stage');stage.setAttribute('aria-hidden','true');
  const sample=create('span','MINTA','motion-factory-sample');sample.dataset.motionPresetSample='1';stage.append(sample);
  const status=create('p','','content-field-help');status.dataset.motionPresetStatus='1';status.setAttribute('role','status');
  const actions=create('div','','motion-keyframes-actions');
  let visible=[],active=null;
  const currentPreset=()=>visible.find(item=>item.id===results.value)||null;
  const currentTimeline=()=>currentPreset()?getMotionTimelinePreset(results.value):null;
  const setStatus=message=>{status.textContent=message;};
  const connected=()=>panel.isConnected!==false&&gallery.isConnected!==false;
  function stopPreview(message=''){
    const running=active;active=null;
    if(running){
      running.observer?.disconnect();
      running.doc.removeEventListener('visibilitychange',running.hidden);
      running.view?.removeEventListener('pagehide',running.pagehide);
      if(typeof running.media?.removeEventListener==='function')running.media.removeEventListener('change',running.reduced);
      else running.media?.removeListener?.(running.reduced);
      try{running.animation.cancel();}catch{}
    }
    stop.disabled=true;if(message)setStatus(message);
  }
  function playPreview(){
    if(disabled||!connected())return;
    stopPreview();const timeline=currentTimeline();if(!timeline)return;
    const gradient=timeline.decoration?.kind==='gradient',color=timeline.decoration?.kind==='color';sample.style.backgroundImage=gradient?'linear-gradient(90deg, #ed4444 0%, #723eff 50%, #21b6f2 100%)':color?'none':'';sample.style.backgroundColor=color?'#202020':'';sample.textContent=gradient||color?'':'MINTA';
    const doc=sample.ownerDocument,view=doc?.defaultView,media=view?.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(doc?.hidden||media?.matches){setStatus('A minta előnézete most statikus: rejtett lap vagy csökkentett mozgás.');return;}
    const animation=playMotionKeyframes(sample,timeline);
    if(!animation){setStatus('A böngésző nem tudja lejátszani ezt a mintát. Az elem változatlan.');return;}
    const running={animation,doc,view,media,observer:null,
      hidden:()=>{if(doc.hidden)stopPreview('Az előnézet leállt.');},pagehide:()=>stopPreview('Az előnézet leállt.'),
      reduced:event=>{if(event.matches)stopPreview('Csökkentett mozgás: a minta statikus.');}};
    active=running;stop.disabled=false;setStatus('A minta előnézete fut; az oldal változatlan.');
    doc.addEventListener('visibilitychange',running.hidden);view?.addEventListener('pagehide',running.pagehide);
    if(typeof media?.addEventListener==='function')media.addEventListener('change',running.reduced);else media?.addListener?.(running.reduced);
    // Observe only while the sub-second finite sample runs. No style reads,
    // animations or model searches per frame. A stale removed panel cancels.
    if(typeof view?.MutationObserver==='function'&&doc.documentElement){
      running.observer=new view.MutationObserver(()=>{if(active===running&&!connected())stopPreview();});
      running.observer.observe(doc.documentElement,{childList:true,subtree:true});
    }
    animation.finished.then(()=>{if(active===running)stopPreview('Az előnézet befejeződött.');},()=>{if(active===running)stopPreview('Az előnézet leállt.');});
  }
  const play=action('Minta lejátszása','preset-preview',playPreview,true);
  const stop=action('Minta leállítása','preset-stop',()=>stopPreview('Az előnézet leállt.'),true);
  const load=action('Minta betöltése a helyi idővonalba','preset-load',()=>{
    if(disabled||!connected())return;const timeline=currentTimeline(),preset=currentPreset();if(!timeline||!preset)return;
    stopPreview();onLoad(timeline);setStatus(preset.title+' betöltve; még nincs alkalmazva.');
  },true);
  actions.append(play,stop,load);
  function syncSelection(){
    stopPreview();const preset=currentPreset(),timeline=currentTimeline();sample.style.backgroundImage='';sample.style.backgroundColor='';sample.textContent='MINTA';
    play.disabled=load.disabled=disabled||!timeline;
    info.textContent=preset&&timeline?`${visible.length} minta. ${preset.title} — ${preset.description} ${motionActiveDuration(timeline)} ms, ${timeline.frames.length} kulcskocka.`:'Nincs a keresésnek megfelelő minta.';
    setStatus('');
  }
  function filter(){
    const previous=results.value;visible=listMotionTimelinePresets({category:category.value,query:query.value}).filter(item=>{const timeline=getMotionTimelinePreset(item.id);return (allowDepth||(!timeline?.depth&&!timeline?.origin&&timeline?.trigger!=='horizontal-progress'))&&(allowHover||timeline?.trigger!=='on-hover')&&(!timeline?.decoration||(['gradient','color'].includes(timeline.decoration.kind)?allowGradient:allowDecoration))});
    results.replaceChildren();
    for(const preset of visible){const option=create('option',preset.title);option.value=preset.id;results.append(option);}
    if(!visible.length){const placeholder=create('option','Nincs találat');placeholder.value='';results.append(placeholder);}
    results.value=visible.some(item=>item.id===previous)?previous:(visible[0]?.id||'');
    results.disabled=disabled||!visible.length;syncSelection();
  }
  query.oninput=filter;category.onchange=filter;results.onchange=syncSelection;
  gallery.ontoggle=()=>{if(!gallery.open)stopPreview();};
  content.append(field('Minták keresése',query,'presetQuery'),field('Minta kategóriája',category,'presetCategory'),field('Idővonal-minta',results,'presetChoice'),info,stage,actions,status);
  gallery.append(content);filter();return gallery;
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

const SOURCE_LABEL = (resolved, device, label=deviceLabel) => resolved.source ?
  `${label(device)} · ${resolved.inherited ? `örökölt innen: ${label(resolved.source)}` : 'saját beállítás'}${resolved.timeline ? '' : ' · kikapcsolva'}` :
  `${label(device)} · nincs egyéni idővonal`;

// Draft values are local to this panel until the explicit Apply button runs a
// single undoable Page Model command (never direct model mutations). Timing
// preview is the existing selected-node Motion preview after applying.
export function renderMotionKeyframesInspector(node, device, { onSet, locked = false, namedPresetsApi, namedPresetsOwner, onNamedOwnerChanged, isCurrent, registry } = {}) {
  const panel = create('section', '', 'motion-keyframes-inspector');
  panel.dataset.motionKeyframesInspector = '1';
  const heading = create('h3', 'Egyéni kulcskockák');
  panel.setAttribute('aria-label', heading.textContent);
  const resolved = resolveMotionKeyframes(node, device,registry);
  const source = create('p', SOURCE_LABEL(resolved, device,id=>registry?.registry?.scopes.find(row=>row.id===id)?.label||deviceLabel(id)), 'motion-keyframes-source');
  source.dataset.motionKeyframesSource = '1';
  panel.append(heading, source, create('p', 'Legfeljebb 8 kulcskocka, 5 alap sáv; támogatott elemen egy további térbeli sáv. A 100%-os állapot mindig visszatér az elem eredeti stílusához. Az egyéni idővonal az előre beállított belépő animáció helyett fut; a szegmensgörbe és az ismétlés is csak alkalmazás után lép életbe.', 'content-field-help'));
  let invalid = false;
  try { validateMotionKeyframes(node,registry); } catch { invalid = true; }
  if (invalid) panel.append(create('p', 'A tárolt idővonal hibás. Nem fut le; hozz létre újat vagy töröld a beállítást.', 'property-validation'));
  const status = create('p', '', 'motion-keyframes-status');
  status.dataset.motionKeyframesStatus = '1'; status.setAttribute('role', 'status');
  const report = (message, error = false) => { if(status.textContent!==message)status.textContent = message; status.classList.toggle('property-validation', error); };
  const controls = create('div', '', 'motion-keyframes-actions');
  const body = create('div', '', 'motion-keyframes-body');
  panel.append(controls);
  let draft = resolved.timeline ? structuredClone(resolved.timeline) : null;
  let cancelMarkerDrag=()=>{},generation=0;
  // Selection is deliberately local to this exact panel/element/device.
  // It is never persisted, transferred across sites or applied automatically.
  let selectedFrameIndices=new Set();
  const disabled = locked || typeof onSet !== 'function';
  // A transfer is local to this exact panel, not a global clipboard or
  // library. The source is rebound on every draw to the current controls so
  // export cannot silently ignore edits that have not yet been applied.
  let readTransferDraft=null;
  const transfer=create('details');transfer.dataset.motionTimelineTransfer='1';
  transfer.append(create('summary','Idővonal import / export (JSON)'));
  const transferBody=create('div');
  transferBody.append(create('p','Az aktuális eszköz idővonalát másolható, V1 adatként exportálhatod, vagy beilleszthetsz egy ilyen idővonalat. Nem tartalmaz lap-, elem-, felhasználó- vagy webhelyazonosítót, és nem futtat kódot. Az import a helyi idővonalat cseréli le; csak az Idővonal alkalmazása után kerül a tervbe. A Mentés és Közzététel továbbra is külön lépés.','content-field-help'));
  const transferText=create('textarea');transferText.rows=6;transferText.maxLength=MOTION_TIMELINE_TRANSFER_MAX_CHARS;
  transferText.spellcheck=false;transferText.disabled=disabled;
  const transferStatus=create('p','','motion-keyframes-status');
  transferStatus.dataset.motionTimelineTransferStatus='1';transferStatus.setAttribute('role','status');
  // Transfer parsing never changes Page Model validity. Do not mark this as
  // a persistence-blocking Inspector property error after a rejected import.
  const reportTransfer=(message,error=false)=>{transferStatus.textContent=message;transferStatus.dataset.motionTransferError=String(error);};
  transferText.oninput=()=>{if(panel.isConnected!==false)reportTransfer('');};
  const transferActions=create('div','','motion-keyframes-actions');
  const exportButton=action('Export a szövegmezőbe','transfer-export',()=>{
    if(disabled||panel.isConnected===false||!readTransferDraft)return;
    cancelMarkerDrag();
    try {
      transferText.value=exportMotionTimelinePreset(readTransferDraft());
      reportTransfer('Az érvényes idővonal exportálva; a szöveg kézzel másolható.');
      transferText.focus?.({preventScroll:true});transferText.select?.();
    } catch(error) { reportTransfer(error.message,true); }
  },true);
  const importButton=action('Import a helyi idővonalba','transfer-import',()=>{
    if(disabled||panel.isConnected===false)return;
    try {
      // Validate before replacing anything: failed imports must leave every
      // previous typed value and selection untouched.
      const imported=importMotionTimelinePreset(transferText.value);if(imported.decoration&&!isDecorationMotionNode(node,imported.decoration.kind))throw new Error('Képi effekt csak képhez vagy ikonhoz, színátmenet csak dekoratív üres térhez tartozhat.');if(imported.origin&&!isOriginMotionNode(node))throw new Error('Animációs forgáspont csak támogatott vizuális elemhez tartozhat.');if(imported.depth&&!isDepthMotionNode(node))throw new Error('Térbeli billenés csak támogatott vizuális elemhez tartozhat.');if(imported.trigger==='horizontal-progress'&&!isHorizontalMotionNode(node))throw new Error('Vízszintes görgetéshez támogatott vizuális elem szükséges.');if(imported.trigger==='sticky-release'&&!isStickyMotionNode(node))throw new Error('Sticky feloldás csak a Sticky elemhez tartozhat.');if(imported.trigger==='on-click'&&!isClickMotionNode(node))throw new Error('Kattintási idővonal csak gombhoz vagy hivatkozáshoz tartozhat.');if(imported.trigger==='on-hover'&&!isHoverMotionNode(node))throw new Error('Egér föléhúzásához támogatott vizuális elem, gomb vagy hivatkozás szükséges.');
      cancelMarkerDrag();draft=imported;selectedFrameIndices.clear();draw();
      reportTransfer('Az idővonal betöltve a helyi piszkozatba. Még nincs alkalmazva.');
      report('Importált, még nem alkalmazott idővonal.');
    } catch(error) { reportTransfer(error.message,true); }
  },disabled);
  transferActions.append(exportButton,importButton);
  transferBody.append(field('Idővonal JSON · másolás / beillesztés',transferText,'transferText'),transferActions,transferStatus);
  transfer.append(transferBody);
  const gallery=createMotionFactoryGallery({panel,disabled,allowDepth:isDepthMotionNode(node),allowHover:isHoverMotionNode(node),allowDecoration:isDecorationMotionNode(node,'blur'),allowGradient:isDecorationMotionNode(node,'gradient'),onLoad:timeline=>{
    if(disabled||panel.isConnected===false)return;cancelMarkerDrag();draft=timeline;selectedFrameIndices.clear();draw();report('Gyári minta betöltve; még nincs alkalmazva.');
  }});
  if(typeof namedPresetsApi==='function')panel.append(renderNamedMotionPresetLibrary({api:namedPresetsApi,expectedOwner:namedPresetsOwner,onOwnerChanged:onNamedOwnerChanged,isCurrent,disabled,readDraft:()=>readTransferDraft?.(),onLoad:timeline=>{
    if(disabled||panel.isConnected===false||isCurrent?.()!==true)throw new Error('A kijelölés megváltozott.');if(timeline.decoration&&!isDecorationMotionNode(node,timeline.decoration.kind))throw new Error('Képi effekt csak képhez vagy ikonhoz, színátmenet csak dekoratív üres térhez tartozhat.');if(timeline.origin&&!isOriginMotionNode(node))throw new Error('Animációs forgáspont csak támogatott vizuális elemhez tartozhat.');if(timeline.depth&&!isDepthMotionNode(node))throw new Error('Térbeli billenés csak támogatott vizuális elemhez tartozhat.');if(timeline.trigger==='horizontal-progress'&&!isHorizontalMotionNode(node))throw new Error('Vízszintes görgetéshez támogatott vizuális elem szükséges.');if(timeline.trigger==='sticky-release'&&!isStickyMotionNode(node))throw new Error('Sticky feloldás csak a Sticky elemhez tartozhat.');if(timeline.trigger==='on-click'&&!isClickMotionNode(node))throw new Error('Kattintási idővonal csak gombhoz vagy hivatkozáshoz tartozhat.');if(timeline.trigger==='on-hover'&&!isHoverMotionNode(node))throw new Error('Egér föléhúzásához támogatott vizuális elem, gomb vagy hivatkozás szükséges.');cancelMarkerDrag();draft=timeline;selectedFrameIndices.clear();draw();report('Saját minta betöltve; még nincs alkalmazva.');
  }}));
  panel.append(gallery,transfer,body,status);

  const commit = value => {
    if(disabled||panel.isConnected===false)return;
    cancelMarkerDrag();
    try { onSet?.(value); }
    catch (error) { report(error?.message || 'Nem menthető az idővonal.', true); }
  };
  controls.append(action('Új idővonal', 'new', () => {
    if(disabled||panel.isConnected===false)return;
    draft = defaultMotionKeyframes(); selectedFrameIndices.clear(); draw(); report('Új, még nem alkalmazott idővonal.');
  }, disabled), action('Kikapcsolás ezen az eszközön', 'off', () => commit(null), disabled),
  action('Öröklés visszaállítása', 'reset', () => commit(undefined), disabled),
  action('Helyi módosítások elvetése','discard',()=>{
    if(disabled||panel.isConnected===false)return;
    cancelMarkerDrag();draft=resolved.timeline?structuredClone(resolved.timeline):null;selectedFrameIndices.clear();draw();
    report('A nem alkalmazott módosítások elvetve.');
  },disabled));
  if(isClickMotionNode(node))controls.append(action('Új kattintási visszajelzés','new-click',()=>{
    if(disabled||panel.isConnected===false)return;
    cancelMarkerDrag();draft=defaultClickMotionKeyframes();selectedFrameIndices.clear();draw();report('Új kattintási visszajelzés; még nincs alkalmazva.');
  },disabled));
  if(isHoverMotionNode(node))controls.append(action('Új egér föléhúzás','new-hover',()=>{
    if(disabled||panel.isConnected===false)return;cancelMarkerDrag();draft=defaultHoverMotionKeyframes(isDepthMotionNode(node));selectedFrameIndices.clear();draw();report('Új egér föléhúzás; az alkalmazás az adott eszköz idővonalát cseréli.');
  },disabled));
  if (locked) panel.append(create('p', 'A zárolt elem mozgása nem szerkeszthető.', 'content-field-help'));

  function draw() {
    cancelMarkerDrag();cancelMarkerDrag=()=>{};
    const version=++generation,current=()=>version===generation&&panel.isConnected!==false;
    body.replaceChildren();
    readTransferDraft=null;exportButton.disabled=true;
    if (!draft) return;
    const timing = create('div', '', 'motion-keyframes-timing');
    const triggerOptions=[['on-load', 'Egyszer, betöltéskor'], ['in-view', 'Egyszer, láthatóvá váláskor'], ['in-view-replay', 'Ismét, visszagörgetéskor'], ['scroll-progress', 'Görgetési pozícióhoz kötve']];if(isHorizontalMotionNode(node))triggerOptions.push(['horizontal-progress','Vízszintes görgetéshez kötve']);if(isStickyMotionNode(node))triggerOptions.push(['sticky-release','Sticky feloldás előtt']);if(isClickMotionNode(node))triggerOptions.push(['on-click','Kattintáskor (natív aktiválás)']);if(isHoverMotionNode(node))triggerOptions.push(['on-hover','Egér föléhúzásakor']);
    const originEnabled=Boolean(draft.origin),depthEnabled=Boolean(draft.depth),decorationEnabled=Boolean(draft.decoration),tracksForDraft=motionTimelineTracks(draft).filter(track=>isMotionTrackAllowed(node,track.key,draft.decoration?.kind));
    const trigger=select(originEnabled?triggerOptions.filter(([value])=>isOriginMotionTrigger(value)):decorationEnabled?triggerOptions.filter(([value])=>isDecorationMotionTrigger(value)):depthEnabled?triggerOptions.filter(([value])=>isDepthMotionTrigger(value)):triggerOptions,draft.trigger,disabled);
    const depthAxis=select([['x','X · vízszintes tengely'],['y','Y · függőleges tengely']],draft.depth?.axis??'y',disabled);
    const perspective=numeric(draft.depth?.perspective??1400,MOTION_DEPTH_LIMITS.minPerspective,MOTION_DEPTH_LIMITS.maxPerspective,1,disabled);
    const gradientAxis=select([['x','Vízszintes'],['y','Függőleges']],draft.decoration?.axis??'x',disabled);
    const decorationColor=create('input');decorationColor.type='color';decorationColor.value=draft.decoration?.color??'#ff4545';decorationColor.disabled=disabled;
    const duration = numeric(draft.duration, MOTION_KEYFRAME_LIMITS.minDuration, MOTION_KEYFRAME_LIMITS.maxDuration, 1, disabled);
    const delay = numeric(draft.delay, 0, MOTION_KEYFRAME_LIMITS.maxDelay, 1, disabled);
    const easing = select(MOTION_KEYFRAME_EASINGS.map(value => [value, EASING_LABELS[value]]), draft.easing, disabled);
    const iterations=select(Array.from({length:MOTION_MAX_ITERATIONS},(_,i)=>[String(i+1),`${i+1}×`]),String(draft.playback?.iterations??1),disabled);
    const direction=select(MOTION_PLAYBACK_DIRECTIONS.map(value=>[value,DIRECTION_LABELS[value]]),draft.playback?.direction??'normal',disabled);
    const speed=select(MOTION_PLAYBACK_SPEEDS.map(value=>[String(value),String(value).replace('.',',')+'×']),String(draft.playback?.speed??1),disabled);
    const iterationsField=field('Lejátszások száma',iterations,'iterations'),directionField=field('Lejátszás iránya',direction,'direction'),speedField=field('Lejátszási sebesség',speed,'speed');
    const playbackHelp=create('p','','content-field-help');playbackHelp.dataset.motionPlaybackHelp='1';
    const segmentHelp=create('p','','content-field-help');segmentHelp.dataset.motionSegmentHelp='1';
    const durationField=field('Időtartam · ms', duration, 'duration'),delayField=field('Késleltetés · ms', delay, 'delay');
    const start=numeric(draft.scrollRange?.start??MOTION_SCROLL_RANGE_DEFAULTS.start,0,100,1,disabled),
      end=numeric(draft.scrollRange?.end??MOTION_SCROLL_RANGE_DEFAULTS.end,0,100,1,disabled);
    const startField=field('Görgetés kezdete · nézet %',start,'scrollStart'),endField=field('Görgetés vége · nézet %',end,'scrollEnd');
    const scrollHelp=create('p','Az elem elrendezési felső éle halad át a nézet tetejétől mért kezdő és végső ponton (0–100%, legalább '+MOTION_SCROLL_MIN_SPAN+' százalékpont különbség). A tartományon kívül vagy fókuszban álló az elem; a görgetés visszafelé is követhető. A ms érték csak a külön indított szerkesztői előnézet időtartama, nincs késleltetés. Rögzített vagy sticky környezetben statikus marad. A görgetési átlátszóság legalább 0,25×, hogy tartalom ne váljon teljesen láthatatlanná egy megtartott görgetési pozíción.','content-field-help');
    scrollHelp.dataset.motionScrollHelp='1';
    timing.append(field('Indítás', trigger, 'trigger'), durationField,delayField, field('Időzítési görbe', easing, 'easing'),startField,endField,iterationsField,directionField,speedField);
    const replayHelp=create('p','Újra lejátszható, ha az elem elhagyta a nézetet, majd ismét láthatóvá válik. Legalább '+MOTION_REPLAY_LIMITS.minInterval/1000+' másodperc a két indítás között, egy oldalra betöltve legfeljebb '+MOTION_REPLAY_LIMITS.maxStarts+' indítás. Fókuszban, rejtett lapon és csökkentett mozgásnál nincs automatikus animáció.','content-field-help');
    replayHelp.dataset.motionReplayHelp='1';
    const clickHelp=create('p','Csak valódi gomb- vagy hivatkozásaktiválás indítja. A művelet, navigáció és billentyűzetes fókusz változatlan. Legfeljebb 800 ms, késleltetés/ismétlés nélkül; végig látható elem (átlátszóság 1), X/Y ±16 px, méret 0,9–1,1, forgatás ±5°.','content-field-help');clickHelp.dataset.motionClickHelp='1';
    const hoverHelp=create('p','Valódi egér föléhúzásakor egyszeri, legfeljebb 800 ms mozgás: végig látható, semleges kezdő- és végpont, térhatás ±8°. Egy betöltéskor legfeljebb 4 indítás, köztük 1,5 mp; érintés, fókusz és csökkentett mozgás esetén statikus. Alkalmazáskor az eszköz meglévő idővonalát cseréli.','content-field-help');hoverHelp.dataset.motionHoverHelp='1';
    const curve=curveControls(draft.curve,disabled);
    body.append(timing,scrollHelp,replayHelp,clickHelp,hoverHelp,playbackHelp,curve.element,segmentHelp);
    let depthToggle=null;
    if(isDepthMotionNode(node)){
      const depthPanel=create('section','','motion-keyframes-body');depthPanel.dataset.motionDepthPanel='1';depthPanel.append(create('p','Térhatású billenés: legfeljebb ±12°, 1000–1800 px perspektíva, időalapú vagy egér föléhúzás (±8°), támogatott vizuális elem. Az eredeti állapot és az elrendezés megmarad. Nagyméretű vagy rögzített elemnél a hatás statikus marad.','content-field-help'));
      depthToggle=action(depthEnabled?'Térhatás eltávolítása':'Térhatás hozzáadása',depthEnabled?'depth-remove':'depth-add',()=>{
        if(disabled||!current())return;cancelMarkerDrag();try{draft=setMotionTimelineDepth(readValidated(),!depthEnabled);draw();report('Nem alkalmazott módosítások.');body.querySelector?.('[data-motion-keyframes-action="'+(depthEnabled?'depth-add':'depth-remove')+'"]')?.focus?.({preventScroll:true});}catch(error){report(error.message,true);}
      },disabled||!depthEnabled&&(decorationEnabled||!isDepthMotionTrigger(draft.trigger)));
      depthPanel.append(depthToggle);if(depthEnabled){const controls=create('div','','motion-keyframes-timing');controls.append(field('Billenési tengely',depthAxis,'depthAxis'),field('Perspektíva · px',perspective,'perspective'));depthPanel.append(controls);}
      body.append(depthPanel);
    }
    let originChoice=null;
    if(isOriginMotionNode(node)){
      const labels=['Bal felső','Felső közép','Jobb felső','Bal közép','Közép','Jobb közép','Bal alsó','Alsó közép','Jobb alsó'];
      const options=[["inherit","Elem eredeti forgáspontja"],...[0,50,100].flatMap((y,yi)=>[0,50,100].map((x,xi)=>[`${x},${y}`,labels[yi*3+xi]]))];
      originChoice=select(options,draft.origin?`${draft.origin.x},${draft.origin.y}`:'inherit',disabled||decorationEnabled||!isOriginMotionTrigger(draft.trigger));
      const originPanel=create('section','','motion-keyframes-body');originPanel.dataset.motionOriginPanel='1';
      originPanel.append(field('Animációs forgáspont',originChoice,'origin'),create('p','Az animáció forgatási és méretezési középpontja: kilenc választható pont. Csak megjelenéshez, tényleges forgatás, méretezés vagy térhatás mellett. A nyugalmi forgáspont változatlan; már transzformált, rögzített vagy túl nagy elemnél statikus.','content-field-help'));
      body.append(originPanel);
      originChoice.onchange=()=>{
        if(disabled||!current())return;cancelMarkerDrag();
        // Keep invalid edits visible so the author may add a rotation/scale;
        // Apply remains subject to exhaustive validation.
        const next=read();
        try{validateMotionTimeline(next);draft=next;draw();report('Nem alkalmazott módosítások.');body.querySelector?.('[data-motion-keyframe-field="origin"]')?.focus?.({preventScroll:true});}
        catch(error){syncTrigger();changed();report(error.message,true);}
      };
    }
    let decorationChoice=null;
    if(isDecorationMotionNode(node)){
      const decorationPanel=create('section','','motion-keyframes-body');decorationPanel.dataset.motionDecorationPanel='1';
      const gradientNode=isDecorationMotionNode(node,'gradient');
      decorationPanel.append(create('p',gradientNode?'Dekoratív üres tér: a Háttér panelen beállított színátmenet egyszeri mozgatása vagy az egyszínű, átlátszatlan háttér egyszeri színkiemelése. A gradiens mérete vagy a cél szín keverése legfeljebb 30%. Színváltásnál 400–800 ms, semleges kezdő- és végpont, egyszeri erősödés és visszatérés, átlátszóság 1. Kép háttérrel vagy nagy elemen statikus marad. A gyári színváltásminta azonnal használható.':'Kép vagy ikon: egyszeri elmosás vagy színes fényudvar, 0–3 px, legfeljebb 800 ms. Nagy, rögzített, már szűrt elemen vagy betelt effektkeretnél az eredeti kép álló marad. Térhatással, ismétléssel vagy késleltetéssel nem kombinálható.','content-field-help'));
      decorationChoice=select(gradientNode?[['off','Nincs háttéreffekt'],['gradient','Színátmenet-mozgás'],['color','Finom színváltás']]:[['off','Nincs képi effekt'],['blur','Elmosás'],['glow','Fényudvar']],draft.decoration?.kind??'off',disabled||depthEnabled||originEnabled);
      decorationPanel.append(field(gradientNode?'Dekoratív háttéreffekt':'Képi effekt',decorationChoice,'decorationKind'));
      if(draft.decoration?.kind==='gradient')decorationPanel.append(field('Mozgás tengelye',gradientAxis,'gradientAxis'));
      if(['glow','color'].includes(draft.decoration?.kind))decorationPanel.append(field(draft.decoration.kind==='color'?'Célszín':'Fény színe',decorationColor,'decorationColor'));
      decorationChoice.onchange=()=>{
        if(disabled||!current())return;cancelMarkerDrag();
        try{draft=setMotionTimelineDecoration(readValidated(),decorationChoice.value==='off'?null:decorationChoice.value);draw();report('Nem alkalmazott módosítások.');body.querySelector?.('[data-motion-keyframe-field="decorationKind"]')?.focus?.({preventScroll:true});}
        catch(error){decorationChoice.value=draft.decoration?.kind??'off';report(error.message,true);}
      };
      body.append(decorationPanel);
    }
    const syncCurve=()=>curve.sync(easing.value==='custom');
    syncCurve();
    let scrollMode=isScrollMotionTrigger(draft.trigger),clickMode=draft.trigger==='on-click',hoverMode=draft.trigger==='on-hover',delayless=scrollMode||clickMode||hoverMode||decorationEnabled,legacyDelay=delayless?0:draft.delay;
    const trackInputs=[];
    function syncTrack(input,track){
      let min=track.min,max=track.max;
      if(clickMode||hoverMode){
        if(track.key==='opacity')min=max=1;
        else if(['x','y'].includes(track.key)){min=-MOTION_CLICK_LIMITS.maxOffset;max=MOTION_CLICK_LIMITS.maxOffset;}
        else if(track.key==='scale'){min=MOTION_CLICK_LIMITS.minScale;max=MOTION_CLICK_LIMITS.maxScale;}
        else if(track.key==='rotate'){min=-MOTION_CLICK_LIMITS.maxRotate;max=MOTION_CLICK_LIMITS.maxRotate;}
        else if(hoverMode&&track.key==='tilt'){min=-MOTION_HOVER_LIMITS.maxTilt;max=MOTION_HOVER_LIMITS.maxTilt;}
      }else if(scrollMode&&track.key==='opacity')min=MOTION_SCROLL_MIN_OPACITY;
      input.min=String(min);input.max=String(max);
    }
    const normalScrollHelp=scrollHelp.textContent;
    const syncTrigger=()=>{
      const nextScroll=isScrollMotionTrigger(trigger.value),nextClick=trigger.value==='on-click',nextHover=trigger.value==='on-hover',nextDelayless=nextScroll||nextClick||nextHover||decorationEnabled;
      if(nextDelayless&&!delayless){legacyDelay=delay.valueAsNumber;delay.value='0';}
      else if(!nextDelayless&&delayless)delay.value=String(Number.isFinite(legacyDelay)?legacyDelay:0);
      scrollMode=nextScroll;clickMode=nextClick;hoverMode=nextHover;delayless=nextDelayless;
      delay.disabled=disabled||delayless;start.disabled=disabled||!scrollMode;end.disabled=disabled||!scrollMode;iterations.disabled=disabled||delayless;direction.disabled=disabled||delayless;speed.disabled=disabled||delayless;
      duration.min=String(draft.decoration?.kind==='color'?400:MOTION_KEYFRAME_LIMITS.minDuration);
      duration.max=String(decorationEnabled?MOTION_DECORATION_LIMITS.maxDuration:clickMode||hoverMode?MOTION_CLICK_LIMITS.maxDuration:MOTION_KEYFRAME_LIMITS.maxDuration);
      for(const {input,track} of trackInputs)syncTrack(input,track);
      durationField.firstElementChild.textContent=scrollMode?'Előnézet időtartama · ms':'Egy lejátszás alapideje · ms';
      scrollHelp.textContent=trigger.value==='horizontal-progress'?'A közvetlen szülő valódi, balról jobbra görgethető vízszintes sávjában az elem bal széle vezérli a hatást (a sáv szélességének százalékában). A szülő legyen relatív pozíciójú, Vízszintes túlcsordulás: auto vagy scroll; a sor elemei ne zsugorodjanak. Az érintés, billentyűzet és görgetősáv natív marad. A tartományon kívül, fókusznál, rejtett nézetben, csökkentett mozgásnál vagy nem megfelelő szülőnél statikus.':trigger.value==='sticky-release'?'A natívan rögzített Sticky elem feloldását megelőző távolság a szülő alsó szélétől, a nézet magasságának százalékában. Csak normál blokk szülőben, felső rögzítéssel; a szülő és az ősei túlcsordulása legyen látható, ne legyenek transzformálva. A feloldáskor a semleges állapot visszaáll; fókusznál és csökkentett mozgásnál nincs hatás.':normalScrollHelp;
      startField.firstElementChild.textContent=trigger.value==='horizontal-progress'?'Görgetés kezdete · sáv %':'Görgetés kezdete · nézet %';endField.firstElementChild.textContent=trigger.value==='horizontal-progress'?'Görgetés vége · sáv %':'Görgetés vége · nézet %';
      for(const field of [startField,endField,scrollHelp]){field.hidden=!scrollMode;field.style.display=scrollMode?'':'none';}
      for(const field of [iterationsField,directionField,speedField,playbackHelp]){field.hidden=delayless;field.style.display=delayless?'none':'';}
      clickHelp.hidden=!clickMode;clickHelp.style.display=clickMode?'':'none';hoverHelp.hidden=!hoverMode;hoverHelp.style.display=hoverMode?'':'none';
      if(depthToggle&&!depthEnabled)depthToggle.disabled=disabled||decorationEnabled||!isDepthMotionTrigger(trigger.value);
      if(originChoice)originChoice.disabled=disabled||decorationEnabled||(!originEnabled&&originChoice.value==='inherit'&&!isOriginMotionTrigger(trigger.value));
      if(decorationChoice&&!decorationEnabled)decorationChoice.disabled=disabled||depthEnabled||Boolean(originChoice&&originChoice.value!=='inherit')||!isDecorationMotionTrigger(trigger.value);
      replayHelp.hidden=trigger.value!=='in-view-replay';replayHelp.style.display=replayHelp.hidden?'none':'';
    };
    syncTrigger();
    const timeline = create('div', '', 'motion-keyframes-timeline');
    timeline.setAttribute('role','group');timeline.setAttribute('aria-label','A kulcskockák vizuális pozíciója');
    const strip = create('div', '', 'motion-keyframes-strip');strip.dataset.motionKeyframeStrip='1';
    const scale = create('div', '', 'motion-keyframes-scale'); scale.setAttribute('aria-hidden','true');
    scale.append(create('span', '0%'), create('span', '50%'), create('span', '100%'));
    timeline.append(strip, scale);
    body.append(create('p','Az egyes belső kulcskockákat a saját sávjukban húzhatod. A nyilak 1, a Shift+nyíl és a PageUp/PageDown 10 százalékponttal lép; Home/End a szabad tartomány szélére visz. Escape megszakítja az éppen folyó húzást. A 0% és 100% végpont rögzített; az alkalmazásig a változás helyi. Érvénytelen idővonalnál előbb javítsd a számmezőket.','content-field-help'),timeline);
    const rows = [], frameActions = [], segmentControls=[];
    const frames = create('ol', '', 'motion-keyframes-frames');
    const batch=create('fieldset','','motion-keyframes-batch');
    batch.hidden=draft.frames.length<=2;
    batch.append(create('legend','Kijelölt kulcskockák'),create('p','Jelöld be a belső kulcskockákat lent. Az eltolás az egész kijelölést azonos százalékponttal mozgatja, a sorrend változatlan. A másolat megtartja az értékeket, a szegmensgörbéket és a relatív távolságokat; az új pozíciók legyenek szabadok. A 0% és 100% nem jelölhető ki. Minden módosítás az alkalmazásig helyi.','content-field-help'));
    const batchSelect=create('div','','motion-keyframes-actions');
    const selectAll=action('Összes belső', 'batch-all',()=>{
      if(disabled||!current())return;cancelMarkerDrag();
      selectedFrameIndices=new Set(rows.flatMap((row,index)=>row.checkbox?[index]:[]));refreshBatch();
    },disabled);
    const clearSelection=action('Kijelölés törlése','batch-clear',()=>{
      if(disabled||!current())return;cancelMarkerDrag();selectedFrameIndices.clear();refreshBatch();
    },disabled);
    batchSelect.append(selectAll,clearSelection);batch.append(batchSelect);
    const shiftInput=numeric(5,-99,99,1,disabled),anchorInput=numeric(50,1,99,1,disabled);
    shiftInput.dataset.motionBatchControl='1';anchorInput.dataset.motionBatchControl='1';
    const shiftButton=action('Eltolás','batch-shift',()=>editBatch('shift',shiftInput.valueAsNumber),disabled);
    const duplicateButton=action('Másolat beszúrása','batch-duplicate',()=>editBatch('duplicate',anchorInput.valueAsNumber),disabled);
    const deleteButton=action('Kijelölt kockák törlése','batch-remove',()=>editBatch('remove'),disabled);
    const shiftRow=create('div','','motion-keyframes-batch-row'),duplicateRow=create('div','','motion-keyframes-batch-row');
    shiftRow.append(field('Eltolás · százalékpont (+ / −)',shiftInput,'batchShift'),shiftButton);
    duplicateRow.append(field('A másolat első pozíciója · %',anchorInput,'batchAnchor'),duplicateButton);
    const batchStatus=create('p','','content-field-help');batchStatus.dataset.motionKeyframeBatchStatus='1';batchStatus.setAttribute('role','status');
    batch.append(shiftRow,duplicateRow,deleteButton,batchStatus);body.append(batch);
    // Keep marker elements stable during input and gestures to preserve
    // keyboard focus/pointer capture; every interior frame has its own rail.
    const refreshMarkers = () => {
      const currentValue=read();
      for(const [index,row] of rows.entries()){
        if(!row.marker)continue;
        const bounds=motionFrameOffsetBounds(currentValue,index),offset=row.offset.valueAsNumber,available=Boolean(!disabled&&bounds&&bounds.max>bounds.min);
        row.offset.min=String(bounds?.min??1);row.offset.max=String(bounds?.max??99);
        row.marker.setAttribute('aria-disabled',String(!available));row.marker.tabIndex=available?0:-1;
        row.marker.setAttribute('aria-valuemin',String(bounds?.min??1));row.marker.setAttribute('aria-valuemax',String(bounds?.max??99));
        const visible=Number.isInteger(offset)&&offset>0&&offset<100;
        // An invalid typed value never becomes a CSS position or a slider
        // value. Its native numeric field remains available for correction.
        row.marker.hidden=!visible;
        row.marker.style.left=visible?offset+'%':'0%';
        row.marker.textContent=visible?(index+1)+'. · '+offset+'%':'';
        row.marker.setAttribute('aria-valuenow',String(visible?offset:1));
        const cue=row.cue?.value.trim();row.marker.title=cue||'';row.marker.setAttribute('aria-valuetext',visible?offset+' százalék'+(cue?' · '+cue:''):'Érvénytelen pozíció');
      }
    };
    const read = () => {
      const scroll=isScrollMotionTrigger(trigger.value),click=isPointerFeedbackTrigger(trigger.value),count=Number(iterations.value),playDirection=direction.value,playSpeed=Number(speed.value);
      return {trigger:trigger.value,duration:duration.valueAsNumber,delay:scroll||click||decorationEnabled?0:delay.valueAsNumber,
        ...(scroll?{scrollRange:{start:start.valueAsNumber,end:end.valueAsNumber}}:{}),easing:easing.value,
        ...(easing.value==='custom'?{curve:curve.read()}:{}),
        ...(depthEnabled?{depth:{axis:depthAxis.value,perspective:perspective.valueAsNumber}}:{}),
        ...(originChoice&&originChoice.value!=='inherit'?{origin:{x:Number(originChoice.value.split(',')[0]),y:Number(originChoice.value.split(',')[1])}}:{}),
        ...(decorationEnabled?{decoration:draft.decoration.kind==='gradient'?{kind:'gradient',axis:gradientAxis.value}:['glow','color'].includes(draft.decoration.kind)?{kind:draft.decoration.kind,color:decorationColor.value}:{kind:'blur'}}:{}),
        ...(!scroll&&!click&&!decorationEnabled&&(count!==1||playDirection!=='normal'||playSpeed!==1)?{playback:{iterations:count,direction:playDirection,...(playSpeed!==1?{speed:playSpeed}:{})}}:{}),
        frames:rows.map(row=>({offset:row.offset.valueAsNumber,
          ...(row.cue?.value.trim()?{label:row.cue.value.trim()}:{}),
          ...Object.fromEntries(tracksForDraft.map(track=>[track.key,row[track.key].valueAsNumber])),
          ...(row.segment&&row.segment.value!=='inherit'?{segment:{easing:row.segment.value,...(row.segment.value==='custom'?{curve:row.segmentCurve.read()}:{})}}:{})}))};
    };
    const readValidated = () => {
      const next = read();
      validateMotionTimeline(next);
      return next;
    };
    readTransferDraft=readValidated;exportButton.disabled=disabled;
    const refreshBatch=()=>{
      const selected=[...selectedFrameIndices],value=read(),bounds=motionFrameBatchOffsetBounds(value,selected);
      for(const [index,row] of rows.entries()){
        if(!row.checkbox)continue;
        const checked=selectedFrameIndices.has(index);row.checkbox.checked=checked;
        row.item.dataset.motionBatchSelected=String(checked);
        if(row.marker)row.marker.dataset.motionBatchSelected=String(checked);
      }
      selectAll.disabled=disabled||rows.length<=2||selected.length===rows.length-2;
      clearSelection.disabled=disabled||!selected.length;
      shiftInput.disabled=anchorInput.disabled=disabled||!bounds;
      shiftInput.min=String(bounds?.min??-99);shiftInput.max=String(bounds?.max??99);
      // The exact duplicate operation additionally checks every occupied
      // offset and the original frame count; a range input alone is not a guard.
      shiftButton.disabled=disabled||!editMotionFrameBatch(value,selected,'shift',shiftInput.valueAsNumber);
      duplicateButton.disabled=disabled||!editMotionFrameBatch(value,selected,'duplicate',anchorInput.valueAsNumber);
      deleteButton.disabled=disabled||!editMotionFrameBatch(value,selected,'remove');
      const detail=!selected.length?'Jelölj ki legalább egy belső kockát.':!bounds?'Előbb javítsd az érvénytelen idővonalértékeket.':
        `Eltolható: ${bounds.min} – ${bounds.max} százalékpont. ${rows.length+selected.length>MOTION_KEYFRAME_LIMITS.maxFrames?'A másolat nem fér el a 8 kockás határon belül.':duplicateButton.disabled?'A másolat kezdőpozíciója vagy valamelyik új pozíció foglalt/tartományon kívüli.':'A másolat beilleszthető.'}`;
      const message=`Kijelölve: ${selected.length}. ${detail}`;
      if(batchStatus.textContent!==message)batchStatus.textContent=message;
    };
    const refreshActions = () => {
      const current = read();
      for (const { button, operation, index } of frameActions) button.disabled = disabled || !canEditMotionFrame(current, operation, index);
      refreshBatch();
    };
    const syncOptions=()=>{
      syncCurve();
      for(const row of segmentControls)row.segmentCurve.sync(row.segment.value==='custom');
      const perSegment=segmentControls.some(row=>row.segment.value!=='inherit');
      segmentHelp.textContent=perSegment?'Szegmensmód: a teljes időtengely egyenletes, minden köztes szakasz egyetlen görbét kap. Az örökölt szegmensek a fenti alapértelmezett görbét használják.':'Az alapértelmezett görbe a teljes idővonalat vezérli. Egy kockából a következőbe külön szegmensgörbét is választhatsz.';
      const cycle=Math.round(duration.valueAsNumber/Number(speed.value)),total=cycle*Number(iterations.value);
      playbackHelp.textContent=`Összes mozgási idő: ${Number.isFinite(total)?total+' ms':'—'}. A késleltetés változatlan. Legalább 120 ms/ciklus, legfeljebb 4 lejátszás és 2000 ms összesen, végtelen ismétlés nélkül. Ha a lejátszás 0%-nál végződik, a kezdő állapotnak is semlegesnek kell lennie.`;
      playbackHelp.classList.toggle('property-validation',!scrollMode&&(!Number.isFinite(total)||cycle<MOTION_KEYFRAME_LIMITS.minDuration||total>MOTION_KEYFRAME_LIMITS.maxDuration));
    };
    const changed = () => {if(!current())return;syncOptions();refreshMarkers(); refreshActions(); report('Nem alkalmazott módosítások.'); };
    let gesture=null;
    const setOffset=(index,requested)=>{
      if(disabled||!current())return false;
      const value=read(),bounds=motionFrameOffsetBounds(value,index);
      if(!bounds||!Number.isFinite(requested))return false;
      const offset=Math.min(bounds.max,Math.max(bounds.min,Math.round(requested)));
      // Validate the exact final value through the same bounded typed model
      // used by numeric input/Apply. Avoid unnecessary writes on repeat events.
      const next=retimeMotionFrame(value,index,offset);
      if(!next)return false;
      if(rows[index].offset.valueAsNumber!==offset){rows[index].offset.value=String(offset);changed();}
      return true;
    };
    const finishGesture=cancel=>{
      const active=gesture;if(!active)return;
      gesture=null;
      const {marker,index,original,pointerId,doc,view,onLost,onHidden,onBlur}=active;
      doc?.removeEventListener?.('lostpointercapture',onLost,true);
      doc?.removeEventListener?.('visibilitychange',onHidden);
      view?.removeEventListener?.('blur',onBlur);
      marker.dataset.motionMarkerDragging='0';
      if(cancel&&current()&&marker.isConnected!==false){
        rows[index].offset.value=String(original);
        changed();report('A húzás megszakítva; a korábbi helyi érték visszaállt.');
      }
      try{if(marker.hasPointerCapture?.(pointerId))marker.releasePointerCapture(pointerId);}catch{/* Native pointer may already be released. */}
    };
    cancelMarkerDrag=()=>finishGesture(true);
    function wireMarker(row,index,rail){
      const marker=create('div','','motion-keyframes-marker-handle');row.marker=marker;
      marker.dataset.motionKeyframeMarker=String(index);marker.setAttribute('role','slider');
      marker.setAttribute('aria-label',index+1+'. kulcskocka pozíciója');marker.setAttribute('aria-orientation','horizontal');
      rail.append(marker);
      const attached=()=>current()&&marker.isConnected!==false;
      const matching=event=>gesture?.marker===marker&&event.pointerId===gesture.pointerId;
      const sample=(event,last=false)=>{
        if(!matching(event))return false;
        if(!attached()||(!last&&event.pointerType==='mouse'&&!(event.buttons&1))){finishGesture(true);return false;}
        const rect=rail.getBoundingClientRect();
        // Cancel if the rail geometry changes while a pointer is captured.
        // Never translate positions against a stale device/zoom/dock layout.
        if(!Number.isFinite(event.clientX)||!Number.isFinite(rect.width)||Math.abs(rect.width-gesture.width)>.5||Math.abs(rect.left-gesture.left)>.5){finishGesture(true);return false;}
        if(!setOffset(index,gesture.original+(event.clientX-gesture.x)*100/gesture.width)){finishGesture(true);return false;}
        event.preventDefault?.();return true;
      };
      marker.onpointerdown=event=>{
        const bounds=motionFrameOffsetBounds(read(),index);
        if(disabled||!attached()||gesture||event.isPrimary===false||event.button!==0||!bounds||bounds.min===bounds.max||!Number.isFinite(event.clientX)||!Number.isInteger(event.pointerId))return;
        if(typeof marker.setPointerCapture!=='function')return; // Numeric/keyboard editing still available.
        const rect=rail.getBoundingClientRect();
        if(!Number.isFinite(rect.width)||rect.width<=0||!Number.isFinite(rect.left))return;
        try{marker.setPointerCapture(event.pointerId);}catch{return;}
        const doc=marker.ownerDocument,view=doc?.defaultView;
        const onLost=lost=>{if(gesture?.marker===marker&&lost.pointerId===event.pointerId)finishGesture(true);};
        const onHidden=()=>{if(doc.hidden)finishGesture(true);},onBlur=()=>finishGesture(true);
        gesture={marker,index,original:row.offset.valueAsNumber,pointerId:event.pointerId,x:event.clientX,width:rect.width,left:rect.left,doc,view,onLost,onHidden,onBlur};
        doc?.addEventListener?.('lostpointercapture',onLost,true);
        doc?.addEventListener?.('visibilitychange',onHidden);
        view?.addEventListener?.('blur',onBlur);
        marker.dataset.motionMarkerDragging='1';marker.focus({preventScroll:true});
        event.preventDefault?.();event.stopPropagation?.();
      };
      marker.onpointermove=event=>{if(sample(event))event.stopPropagation?.();};
      marker.onpointerup=event=>{if(sample(event,true)){finishGesture(false);event.stopPropagation?.();}};
      marker.onpointercancel=marker.onlostpointercapture=event=>{if(matching(event))finishGesture(true);};
      marker.onblur=()=>{if(gesture?.marker===marker)finishGesture(true);};
      marker.onkeydown=event=>{
        if(!attached()||disabled||event.ctrlKey||event.metaKey||event.altKey)return;
        if(event.key==='Escape'&&gesture?.marker===marker){finishGesture(true);event.preventDefault();event.stopPropagation();return;}
        const bounds=motionFrameOffsetBounds(read(),index);if(!bounds||bounds.min===bounds.max)return;
        const step=event.shiftKey?10:1,offset=row.offset.valueAsNumber;
        const positions={ArrowLeft:offset-step,ArrowDown:offset-step,ArrowRight:offset+step,ArrowUp:offset+step,PageDown:offset-10,PageUp:offset+10,Home:bounds.min,End:bounds.max};
        if(!Object.hasOwn(positions,event.key))return;
        event.preventDefault();event.stopPropagation();
        if(gesture){finishGesture(true);return;}
        setOffset(index,positions[event.key]);
      };
    }
    const edit = (operation, index) => {
      if(disabled||!current())return;
      cancelMarkerDrag();
      try {
        const result = editMotionFrame(readValidated(), operation, index);
        if (!result) throw new Error('Ez a művelet a kiválasztott kulcskockán nem végezhető el.');
        draft = result.timeline; selectedFrameIndices.clear(); draw(); report('Nem alkalmazott módosítások.');
        const target = body.querySelector(`[data-motion-keyframe-index="${result.index}"] [data-motion-keyframe-field="offset"]:not(:disabled)`);
        (target || body.querySelector('[data-motion-keyframes-action="add"]:not(:disabled)') || body.querySelector('[data-motion-keyframes-action="apply"]'))?.focus({ preventScroll: true });
      } catch (error) { report(error.message, true); }
    };
    const editBatch=(operation,value)=>{
      if(disabled||!current())return;
      cancelMarkerDrag();
      try{
        const result=editMotionFrameBatch(readValidated(),[...selectedFrameIndices],operation,value);
        if(!result)throw new Error('A kijelölt kockák művelete nem végezhető el ezen a pozíción.');
        draft=result.timeline;selectedFrameIndices=new Set(result.indices);
        draw();report('Nem alkalmazott módosítások.');
        const target=(operation==='shift'?body.querySelector('[data-motion-keyframe-field="batchShift"]:not(:disabled)'):
          operation==='duplicate'?body.querySelector('[data-motion-keyframe-field="batchAnchor"]:not(:disabled)'):body.querySelector('[data-motion-keyframes-action="batch-all"]:not(:disabled)'))||
          body.querySelector('[data-motion-keyframe-select]:checked:not(:disabled)')||
          body.querySelector('[data-motion-keyframes-action="add"]:not(:disabled)')||
          body.querySelector('[data-motion-keyframes-action="apply"]');
        target?.focus({preventScroll:true});
      }catch(error){report(error.message,true);}
    };
    const frameAction = (label, operation, index, key = operation) => {
      const button = action(label, key, () => edit(operation, index), disabled || !canEditMotionFrame(draft, operation, index));
      if (Number.isInteger(index)) button.setAttribute('aria-label', `${index + 1}. kulcskocka: ${label}`);
      frameActions.push({ button, operation, index }); return button;
    };
    body.oninput = event=>{
      // Native checkbox input fires before change. Its own change handler
      // must capture the new checked value before refreshing selection.
      if(event?.target?.dataset?.motionKeyframeSelect!==undefined)return;
      cancelMarkerDrag();if(event?.target?.dataset?.motionBatchControl==='1'){refreshBatch();return;}changed();
    };
    trigger.onchange=()=>{cancelMarkerDrag();syncTrigger();changed();};easing.onchange=()=>{cancelMarkerDrag();changed();};
    for (const [index, frame] of draft.frames.entries()) {
      const first = index === 0, last = index === draft.frames.length - 1;
      const item = create('li', '', 'motion-keyframes-frame'); item.dataset.motionKeyframeIndex = String(index);
      const headline = create('div', '', 'motion-keyframes-frame-heading');
      headline.append(create('strong', first ? 'Kezdő állapot' : last ? 'Eredeti állapot' : `Kulcskocka ${index + 1}`));
      const offset = numeric(frame.offset, first ? 0 : last ? 100 : 1, first ? 0 : last ? 100 : 99, 1, disabled || first || last);
      const row = { offset,item }; rows.push(row);
      headline.append(field('Idővonal · %', offset, 'offset'));
      if (!first && !last) {
        const label=create('label','','motion-keyframes-batch-choice');
        const checkbox=create('input');checkbox.type='checkbox';checkbox.disabled=disabled;
        checkbox.dataset.motionKeyframeSelect=String(index);checkbox.dataset.motionBatchControl='1';
        checkbox.setAttribute('aria-label',`${index+1}. kulcskocka kijelölése`);
        checkbox.onchange=()=>{
          if(disabled||!current())return;const checked=checkbox.checked;cancelMarkerDrag();
          if(checked)selectedFrameIndices.add(index);else selectedFrameIndices.delete(index);
          refreshBatch();
        };
        label.append(checkbox,create('span','Kijelölés'));headline.append(label);row.checkbox=checkbox;
        const remove = frameAction('Törlés', 'remove', index);
        remove.setAttribute('aria-label', `${index + 1}. kulcskocka törlése`); headline.append(remove);
      }
      item.append(headline);
      const cue=create('input');cue.type='text';cue.value=frame.label??'';cue.maxLength=MOTION_CUE_MAX_CHARS;cue.disabled=disabled;cue.placeholder='Pl. Kiemelés';row.cue=cue;
      cue.setAttribute('aria-label',(index+1)+'. kulcskocka címkéje');item.append(field('Címke · nem jelenik meg az oldalon',cue,'cue'));cue.title='A címke a mentett és publikált oldalmodell része; ne írj bele bizalmas adatot.';
      const tracks = create('div', '', 'motion-keyframes-tracks');
      for (const track of tracksForDraft) {
        const input = numeric(frame[track.key], scrollMode&&track.key==='opacity'?MOTION_SCROLL_MIN_OPACITY:track.min, track.max, track.step, disabled || last);
        trackInputs.push({input,track});syncTrack(input,track);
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
        segment.onchange=()=>{cancelMarkerDrag();changed();};
        const tools = create('div', '', 'motion-keyframes-actions');
        tools.append(frameAction('Beszúrás utána', 'insert-after', index), frameAction('Másolat utána', 'duplicate-after', index));
        if (!first) tools.append(frameAction('Korábbra', 'earlier', index), frameAction('Későbbre', 'later', index));
        item.append(tools);
      }
      frames.append(item);
    }
    // A common reference rail with two fixed endpoint anchors, then one
    // interactive lane per interior frame. Even adjacent 1% positions keep
    // separate pointer/touch targets and an identical percentage axis.
    const anchors=create('div','','motion-keyframes-marker-anchor-rail');anchors.setAttribute('aria-hidden','true');
    for(const offset of [0,100]){const anchor=create('span','','motion-keyframes-marker');anchor.style.left=offset+'%';anchors.append(anchor);}
    strip.append(anchors);
    for(let index=1;index<rows.length-1;index++){
      const rail=create('div','','motion-keyframes-marker-rail');rail.dataset.motionKeyframeRail=String(index);
      wireMarker(rows[index],index,rail);strip.append(rail);
    }
    body.append(frames); syncOptions();refreshMarkers();
    const editActions = create('div', '', 'motion-keyframes-actions');
    editActions.append(frameAction('+ Kulcskocka', 'insert-largest', undefined, 'add'), action('Idővonal alkalmazása', 'apply', () => {
      if(disabled||!current())return;cancelMarkerDrag();
      try { commit(readValidated()); }
      catch (error) { report(error.message, true); }
    }, disabled));
    refreshActions();
    body.append(editActions, create('p', 'Alkalmazás után az Animáció előnézetében lejátszható, szüneteltethető és az idővonal csúszkájával pozicionálható. Az alkalmazás a tervet módosítja, a Mentés külön művelet. A csökkentett mozgás beállításakor az eredeti állapot látható.', 'content-field-help'));
  }
  draw();
  return panel;
}
