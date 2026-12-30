import {deriveSharedMotionTimeline,createSharedMotionPreview,SHARED_MOTION_ZOOMS,planSharedMotionRetiming,planSharedMotionSequence,planSharedMotionChain,createMotionChainPreview} from '../core/shared-motion-timeline.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {motionFrameOffsetBounds,retimeMotionFrame,motionTimelineMarkers} from '../core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
const deviceLabels={desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'};
const ms=value=>Math.round(value)+' ms';
export function createSharedMotionTimeline({getContext,getElement,prefersReducedMotion=()=>false,onBeforePreview=()=>{},canEditNode=()=>false,onApplyRetiming=null,onApplyChain=null,document:doc=globalThis.document}){
  const element=doc.createElement('section');element.className='shared-motion-timeline';element.dataset.sharedMotionTimeline='1';
  const create=(tag,text,className)=>{const item=doc.createElement(tag);if(text!==undefined)item.textContent=text;if(className)item.className=className;return item;};
  const title=create('h3','Közös kulcskockás idővonal');element.append(title);
  const help=create('p','Az alkalmazott egyéni idővonalak közös időtengelyen, rétegsorrendben. A késleltetés, az időtartam, a szegmensgörbék, az ismétlések és a kulcskockák a nézethez tartoznak; a határpont a következő lejátszás kezdete. Az előnézet minden indítást közös nullpontról mutat, a görgetéshez kötött publikált indítást nem szimulálja. A lejátszás nem módosítja a dokumentumot. A sávok köztes kulcskockái külön alkalmazható piszkozatként időzíthetők.','content-field-help');element.append(help);
  const actions=create('div',undefined,'shared-motion-actions');
  const button=(key,label)=>{const item=create('button',label);item.type='button';item.dataset.sharedMotionAction=key;actions.append(item);return item;};
  const play=button('play','Lejátszás'),pause=button('pause','Szünet'),stop=button('stop','Leállítás');element.append(actions);
  const seekLabel=create('label','Közös lejátszási pozíció','shared-motion-control');
  const seek=create('input');seek.type='range';seek.min='0';seek.max='0';seek.step='1';seek.value='0';seek.dataset.sharedMotionSeek='1';seek.setAttribute('aria-label','Közös lejátszási pozíció');seekLabel.append(seek);
  const time=create('span','0 ms / 0 ms','shared-motion-time');time.dataset.sharedMotionTime='1';seekLabel.append(time);element.append(seekLabel);
  const options=create('div',undefined,'shared-motion-options');
  const zoomLabel=create('label','Időtengely nagyítása','shared-motion-control'),zoom=create('select');zoom.dataset.sharedMotionZoom='1';zoom.setAttribute('aria-label','Időtengely nagyítása');
  for(const z of SHARED_MOTION_ZOOMS){const option=create('option',z+'×');option.value=String(z);zoom.append(option);}zoom.value='1';zoomLabel.append(zoom);
  const markerLabel=create('label','Ugrás kulcskockára','shared-motion-control'),marker=create('select');marker.dataset.sharedMotionMarker='1';marker.setAttribute('aria-label','Ugrás kulcskockára');markerLabel.append(marker);options.append(zoomLabel,markerLabel);element.append(options);
  const scroll=create('div',undefined,'shared-motion-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Közös idővonal sávjai; vízszintesen görgethető');const tracks=create('div',undefined,'shared-motion-tracks');tracks.dataset.sharedMotionTracks='1';scroll.append(tracks);element.append(scroll);
  const retimeActions=create('div',undefined,'shared-motion-actions');retimeActions.hidden=typeof onApplyRetiming!=='function';
  const retimeApply=create('button','Időzítések alkalmazása'),retimeCancel=create('button','Időzítések elvetése');
  for(const [item,key] of [[retimeApply,'apply'],[retimeCancel,'cancel']]){item.type='button';item.dataset.sharedMotionRetimeAction=key;item.disabled=true;retimeActions.append(item);}
  element.append(retimeActions);
  const sequencePanel=create('section',undefined,'shared-motion-sequence');sequencePanel.hidden=typeof onApplyRetiming!=='function';
  const sequenceHelp=create('p','Betöltési sorrend rétegsorrendben: az egyik véges idővonal vége után indul a következő. Az első késleltetés megmarad. Csak előre számított időzítés, nem futásidejű eseménylánc; statikus vagy korlátozott mozgásnál effekt kimaradhat.','content-field-help');
  const gapLabel=create('label','Sávok közötti szünet (ms)','shared-motion-control'),gapInput=create('input');gapInput.type='number';gapInput.min='0';gapInput.max='200';gapInput.step='1';gapInput.value='0';gapInput.dataset.sharedMotionSequenceGap='1';gapLabel.append(gapInput);
  sequencePanel.append(sequenceHelp,gapLabel);
  const sequenceButtons=create('div',undefined,'shared-motion-actions');sequencePanel.append(sequenceButtons);
  const sequencePreview=create('button','Sorrend előnézete'),sequenceApply=create('button','Sorrend alkalmazása'),sequenceCancel=create('button','Sorrend elvetése');
  for(const [item,key] of [[sequencePreview,'preview'],[sequenceApply,'apply'],[sequenceCancel,'cancel']]){item.type='button';item.dataset.sharedMotionSequenceAction=key;sequenceButtons.append(item);}
  const sequenceRows=create('ol');sequenceRows.dataset.sharedMotionSequenceRows='1';sequenceRows.setAttribute('aria-label','Tervezett betöltési sorrend');sequenceRows.hidden=true;
  const sequenceStatus=create('p','','content-field-help');sequenceStatus.dataset.sharedMotionSequenceStatus='1';sequenceStatus.setAttribute('role','status');
  sequencePanel.append(sequenceRows,sequenceStatus);element.append(sequencePanel);

  const chainPanel=create('section',undefined,'shared-motion-sequence');chainPanel.hidden=typeof onApplyChain!=='function';
  chainPanel.append(create('h4','Valódi eseménylánc'),create('p','A következő sáv csak az előző natív animáció sikeres befejezésekor indul. Megszakításkor a további elemek statikusak maradnak. Nézetenként egy lánc; sorrendje a rétegsorrend. A mentett előnézetben az indítási feltétel is működik.','content-field-help'));
  const chainButtons=create('div',undefined,'shared-motion-actions'),chainPropose=create('button','Lánc összeállítása'),chainPlay=create('button','Lánc lejátszása'),chainApply=create('button','Lánc alkalmazása'),chainStop=create('button','Lánc leállítása');
  for(const [item,key] of [[chainPropose,'propose'],[chainPlay,'play'],[chainApply,'apply'],[chainStop,'stop']]){item.type='button';item.dataset.sharedMotionChainAction=key;chainButtons.append(item);}
  const chainRows=create('ol');chainRows.dataset.sharedMotionChainRows='1';chainRows.hidden=true;chainRows.setAttribute('aria-label','Tervezett eseménylánc');
  const chainStatus=create('p','','content-field-help');chainStatus.dataset.sharedMotionChainStatus='1';chainStatus.setAttribute('role','status');
  chainPanel.append(chainButtons,chainRows,chainStatus);element.append(chainPanel);
  const status=create('p','', 'content-field-help');status.dataset.sharedMotionStatus='1';status.setAttribute('role','status');status.setAttribute('aria-live','polite');element.append(status);
  let model=null,scope=null,markers=[],playheads=[],disposed=false,lastMode=null,lastMessage=null,lastTransport=null,lastCursor=null;
  const staged=new Map();let retimeRows=new Map(),retimeMessage='',sequenceDraft=null,chainDraft=null;
  const allowed=()=>!disposed&&element.isConnected&&!doc.hidden&&!prefersReducedMotion();
  const context=()=>getContext()||{};
  function isCurrent(plan,entries){
    if(!scope||!allowed())return false;
    const current=context(),ids=current.selection?.ids;
    if(current.page!==scope.page||current.page?.id!==plan.pageId||current.device!==plan.device||!Array.isArray(ids)||ids.length!==scope.ids.size||ids.some(id=>!scope.ids.has(id)))return false;
    // Canvas rerender disposes the session. Avoid a DOM query per animated
    // element on every clock frame; connected identity/device checks suffice.
    return entries.every(({id,element:target})=>target.isConnected&&target.dataset.nodeId===id&&target.dataset.device===plan.device);
  }
  function editCurrent(id){
    if(disposed||!element.isConnected||doc.hidden||typeof onApplyRetiming!=='function'||!scope)return false;
    const current=context(),ids=current.selection?.ids;
    return current.page===scope.page&&current.device===model?.device&&current.scopeKey===scope.key&&
      Array.isArray(ids)&&ids.length===scope.ids.size&&ids.every(id=>scope.ids.has(id))&&scope.ids.has(id)&&canEditNode(id);
  }
  const chainPreview=createMotionChainPreview({canRun:()=>allowed()&&Boolean(chainDraft)&&model?.rows.every(row=>editCurrent(row.id))&&!planSharedMotionChain(model,context(),{canEditNode}).reason,onChange:message=>{chainStatus.textContent=message;chainStop.disabled=!chainPreview.active;}});
  function clearChain(){chainPreview.stop();chainDraft=null;chainRows.replaceChildren();chainRows.hidden=true;}
  function proposeChain(){
    if(disposed||staged.size||sequenceDraft||!model||!model.rows.every(row=>editCurrent(row.id)))return;
    preview.stop();clearChain();const result=planSharedMotionChain(model,context(),{canEditNode});
    if(result.reason){chainStatus.textContent=result.reason;updateRetime();return;}
    chainDraft=result;for(const row of result.rows)chainRows.append(create('li',row.label));
    chainRows.hidden=false;chainStatus.textContent=result.already?'Ez a lánc már alkalmazva van.':'A lánc még nincs alkalmazva.';updateRetime();
  }
  chainPropose.addEventListener('click',proposeChain);
  chainPlay.addEventListener('click',()=>{if(!chainDraft||!allowed())return;preview.stop();onBeforePreview();chainPreview.start(chainDraft.rows,getElement);updateRetime();});
  chainStop.addEventListener('click',()=>{chainPreview.stop('A lánc előnézete leállt.');updateRetime();});
  chainApply.addEventListener('click',()=>{
    if(!chainDraft||chainDraft.already||!model.rows.every(row=>editCurrent(row.id)))return;
    const fresh=planSharedMotionChain(model,context(),{canEditNode});
    if(fresh.reason||JSON.stringify(fresh.ids)!==JSON.stringify(chainDraft.ids)){clearChain();chainStatus.textContent=fresh.reason||'A lánc megváltozott.';updateRetime();return;}
    chainPreview.stop();
    try{if(onApplyChain(fresh.ids,{page:scope.page,device:model.device,scopeKey:scope.key,ids:[...scope.ids]})!==true){chainStatus.textContent='A lánc nem alkalmazható.';return;}}
    catch{chainStatus.textContent='A lánc nem alkalmazható.';return;}
    if(!disposed)reloadModel();
  });
  function updateRetime(){
    const canApply=staged.size>0&&[...staged.keys()].every(editCurrent);
    retimeApply.disabled=!canApply||Boolean(sequenceDraft);retimeCancel.disabled=!staged.size;
    chainPropose.disabled=disposed||staged.size>0||Boolean(sequenceDraft)||!model?.duration||!!model.reason;chainPlay.disabled=!chainDraft||!allowed();chainApply.disabled=!chainDraft||chainDraft.already||!model?.rows.every(row=>editCurrent(row.id));chainStop.disabled=!chainPreview.active;
    sequencePreview.disabled=disposed||staged.size>0||!model?.duration||!!model.reason;sequenceApply.disabled=!sequenceDraft?.actions?.length||!sequenceDraft.actions.every(action=>editCurrent(action.payload.nodeId));sequenceCancel.disabled=!sequenceDraft;
  }
  function syncEditRow(row){
    const info=retimeRows.get(row.id);if(!info)return;
    const value=staged.get(row.id)||row.timeline;
    for(const {index,slider,number,readout} of info.fields){
      const bounds=motionFrameOffsetBounds(value,index),offset=value.frames[index].offset;
      const available=Boolean(editCurrent(row.id)&&bounds&&bounds.min<bounds.max);
      for(const field of [slider,number]){field.min=String(bounds?.min??offset);field.max=String(bounds?.max??offset);field.value=String(offset);field.disabled=!available;}
      readout.textContent=offset+'%'+(value.frames[index].label?' · '+value.frames[index].label:'');
    }
    const marks=motionTimelineMarkers(value);
    info.points.forEach((point,index)=>{const frame=marks[index];if(frame){point.style.left=frame.time/model.duration*100+'%';point.title=(frame.iteration?frame.iteration+'. lejátszás · ':'')+frame.offset+'% · '+ms(frame.time)+(frame.label?' · '+frame.label:'');}});
  }
  function stageOffset(row,index,offset){
    if(chainDraft)clearChain();
    if(sequenceDraft)clearSequence('A sorrend előnézete elvetve; most köztes pontot módosítasz.');
    if(!editCurrent(row.id)){retimeMessage='A réteg vagy a nézet megváltozott.';syncEditRow(row);update(preview.snapshot());return;}
    const current=staged.get(row.id)||row.timeline,next=retimeMotionFrame(current,index,offset);
    if(!next){retimeMessage='A köztes kulcskocka csak a szomszédos pontok között helyezhető el.';syncEditRow(row);update(preview.snapshot());return;}
    preview.stop();retimeMessage='';
    if(JSON.stringify(next)===JSON.stringify(row.timeline))staged.delete(row.id);else staged.set(row.id,next);
    syncEditRow(row);update(preview.snapshot());
  }
  function statusText(snapshot){
    if(retimeMessage)return retimeMessage;
    if(staged.size)return staged.size+' sáv időzítése módosítva · alkalmazás vagy elvetés szükséges.';
    if(sequenceDraft)return 'A betöltési sorrend még nem alkalmazott; ellenőrizd az előnézetet.';
    if(prefersReducedMotion())return 'A csökkentett mozgás beállítása miatt a közös előnézet nem indítható.';
    if(model?.reason)return model.reason;
    return snapshot.message||({playing:'A közös előnézet fut.',paused:'A közös idővonal szünetel. A pozíció módosítható.',ended:'A közös előnézet befejeződött; a statikus tartalom megmarad.',idle:'Álló vászon · csak külön indításra mozog.',error:'A közös előnézet nem érhető el.'}[snapshot.mode]||'');
  }
  function update(snapshot){
    const enabled=allowed()&&Boolean(model?.duration)&&!model.reason&&!staged.size&&!sequenceDraft;
    const running=preview.active;
    const transport=[enabled,running,snapshot.mode,model?.duration||0].join(':');
    if(lastTransport!==transport){
      lastTransport=transport;play.disabled=!enabled;pause.disabled=!enabled||!running;stop.disabled=!running;
      seek.disabled=!enabled;marker.disabled=!enabled;zoom.disabled=!model?.duration;
      pause.textContent=snapshot.mode==='paused'?'Folytatás':'Szünet';play.textContent=running?'Újraindítás':'Lejátszás';
      seek.max=String(model?.duration||0);
    }
    const duration=model?.duration||0,cursor=Math.min(duration,Math.max(0,snapshot.time||0)),shown=Math.round(cursor),cursorKey=shown+':'+duration;
    if(lastCursor!==cursorKey){
      lastCursor=cursorKey;seek.value=String(shown);seek.setAttribute('aria-valuetext',ms(shown)+' / '+ms(duration));
      time.textContent=ms(shown)+' / '+ms(duration);
      for(const line of playheads)line.style.left=(duration?shown/duration*100:0)+'%';
    }
    updateRetime();
    const message=statusText(snapshot);
    if(lastMode!==snapshot.mode||lastMessage!==message){status.textContent=message;lastMode=snapshot.mode;lastMessage=message;}
  }
  const preview=createSharedMotionPreview({canRun:allowed,isCurrent,onChange:update});
  // A percentage on an Inspector grid child can resolve against a constrained
  // or intrinsic width. Use the actual scrollport content width and explicitly
  // permit the track to grow beyond it. The outer panel never grows with zoom.
  let appliedWidth=0;
  function setZoom(){
    const z=Number(zoom.value),factor=SHARED_MOTION_ZOOMS.includes(z)?z:1;
    const css=doc.defaultView?.getComputedStyle(scroll);
    const padding=(parseFloat(css?.paddingLeft)||0)+(parseFloat(css?.paddingRight)||0);
    const base=Math.max(0,scroll.clientWidth-padding);
    if(!base)return;
    const next=Math.round(base*factor);
    if(next===appliedWidth)return;
    const relative=appliedWidth?scroll.scrollLeft/appliedWidth:0;
    appliedWidth=next;
    tracks.style.width=next+'px';tracks.style.maxWidth='none';tracks.style.minWidth=next+'px';
    scroll.scrollLeft=Math.round(relative*next);
  }
  const ResizeObserverClass=doc.defaultView?.ResizeObserver;
  const sizeObserver=ResizeObserverClass?new ResizeObserverClass(setZoom):null;
  sizeObserver?.observe(scroll);
  function draw(){
    tracks.replaceChildren();marker.replaceChildren();markers=[];playheads=[];retimeRows=new Map();lastCursor=null;lastTransport=null;
    const placeholder=create('option','Válassz kulcskockát');placeholder.value='';marker.append(placeholder);marker.value='';
    if(!model||model.reason||!model.duration){scroll.hidden=true;return;}
    scroll.hidden=false;
    const scale=create('div',undefined,'shared-motion-ruler');
    for(let i=0;i<5;i++){const tick=create('span',ms(model.duration*i/4));scale.append(tick);}tracks.append(scale);
    for(const [index,row] of model.rows.entries()){
      const container=create('div',undefined,'shared-motion-row');container.dataset.sharedMotionTrack=row.id;
      const label=create('strong',row.label,'shared-motion-track-label');container.append(label);
      const summary=create('small',ms(row.start)+' – '+ms(row.end)+' · '+(row.activeTracks.join(', ')||'Semleges értékek')+(row.inherited?' · Örökölt: '+(deviceLabels[row.source]||row.source):'')+(['scroll-progress','horizontal-progress','sticky-release'].includes(row.timeline.trigger)?(row.timeline.trigger==='horizontal-progress'?' · Vízszintes sáv: ':' · Görgetés: ')+row.timeline.scrollRange.start+'% → '+row.timeline.scrollRange.end+'% (itt időalapú előnézet)':row.timeline.trigger==='in-view-replay'?' · Visszagörgetéskor ismét (itt egy indítás)':row.timeline.trigger==='on-click'?' · Kattintáskor (itt egy indítás)':row.timeline.trigger==='on-hover'?' · Egér föléhúzásakor (itt egy indítás)':'' )+(row.timeline.easing==='custom'?' · Egyéni Bézier':'')+(row.timeline.frames.some(frame=>frame.segment)?' · Szegmensgörbék':'')+(row.timeline.playback?` · ${row.timeline.playback.iterations}× (${{normal:'előre',reverse:'visszafelé',alternate:'oda-vissza','alternate-reverse':'visszafelé induló oda-vissza'}[row.timeline.playback.direction]})`:''),'shared-motion-track-summary');container.append(summary);
      const strip=create('div',undefined,'shared-motion-strip');strip.setAttribute('aria-hidden','true');
      const bar=create('span',undefined,'shared-motion-bar');bar.style.left=row.start/model.duration*100+'%';bar.style.width=(row.end-row.start)/model.duration*100+'%';strip.append(bar);
      const points=[];
      for(const frame of row.markers){
        const iteration=frame.iteration?`${frame.iteration}. lejátszás · `:'';
        const point=create('span',undefined,'shared-motion-marker');point.style.left=frame.time/model.duration*100+'%';point.title=iteration+frame.offset+'% · '+ms(frame.time)+(frame.label?' · '+frame.label:'');strip.append(point);points.push(point);
        markers.push({id:row.id,label:(index+1)+'. '+row.label+' · '+iteration+frame.offset+'% · '+ms(frame.time)+(frame.label?' · '+frame.label:''),time:frame.time,order:index,offset:frame.offset});
      }
      const line=create('span',undefined,'shared-motion-playhead');strip.append(line);playheads.push(line);
      container.append(strip);
      const info={fields:[],points};retimeRows.set(row.id,info);
      if(typeof onApplyRetiming==='function'&&row.timeline.frames.length>2){
        const editor=create('div',undefined,'shared-motion-retime-fields');
        for(let index=1;index<row.timeline.frames.length-1;index++){
          const group=create('div',undefined,'shared-motion-retime-field'),label=create('label',row.label+' · '+index+'. köztes pont','shared-motion-control');
          const slider=create('input');slider.type='range';slider.step='1';slider.dataset.sharedMotionRetimeSlider=String(index);slider.setAttribute('aria-label',row.label+' · '+index+'. köztes pont pozíciója');
          const number=create('input');number.type='number';number.step='1';number.dataset.sharedMotionRetimeNumber=String(index);number.setAttribute('aria-label',row.label+' · '+index+'. köztes pont pontos százaléka');
          const readout=create('span',undefined,'shared-motion-time');label.append(slider);group.append(label,number,readout);editor.append(group);
          slider.addEventListener('input',()=>stageOffset(row,index,Number(slider.value)));
          number.addEventListener('change',()=>stageOffset(row,index,number.value.trim()===''?NaN:Number(number.value)));
          info.fields.push({index,slider,number,readout});
        }
        container.append(editor);syncEditRow(row);
      }
      tracks.append(container);

    }
    markers.sort((a,b)=>a.time-b.time||a.order-b.order||a.offset-b.offset);
    for(const [index,entry] of markers.entries()){const option=create('option',entry.label);option.value=String(index);marker.append(option);}
    setZoom();
    // Initial draw can occur before the element is mounted.
    queueMicrotask(()=>{if(!disposed)setZoom()});
  }
  function clearSequence(message=''){
    sequenceDraft=null;sequenceRows.replaceChildren();sequenceRows.hidden=true;sequenceStatus.textContent=message;
  }
  function showSequence(){
    if(disposed||staged.size||!scope||!model||!model.rows.every(row=>editCurrent(row.id)))return;
    preview.stop();clearChain();clearSequence();
    const gap=gapInput.value.trim()===''?NaN:Number(gapInput.value),result=planSharedMotionSequence(model,context(),gap,{canEditNode});
    if(result.reason){sequenceStatus.textContent=result.reason;update(preview.snapshot());return;}
    sequenceDraft={...result,gap};
    for(const row of result.rows)sequenceRows.append(create('li',row.label+' · '+ms(row.start)+' – '+ms(row.end)));
    sequenceRows.hidden=false;sequenceStatus.textContent=result.actions.length?'A sorrend még nem lett alkalmazva.':'A kijelölt sávok már ebben a sorrendben vannak.';update(preview.snapshot());
  }
  sequencePreview.addEventListener('click',showSequence);
  gapInput.addEventListener('input',()=>{clearSequence('A szünet megváltozott; indíts új sorrend-előnézetet.');update(preview.snapshot());});
  sequenceCancel.addEventListener('click',()=>{clearSequence('A sorrend előnézete elvetve.');update(preview.snapshot());});
  sequenceApply.addEventListener('click',()=>{
    if(disposed||!sequenceDraft?.actions.length||!model?.rows.every(row=>editCurrent(row.id)))return;
    const fresh=planSharedMotionSequence(model,context(),sequenceDraft.gap,{canEditNode});
    if(fresh.reason||JSON.stringify(fresh.actions)!==JSON.stringify(sequenceDraft.actions)){clearSequence(fresh.reason||'A sorrend már nem aktuális.');update(preview.snapshot());return;}
    preview.stop();
    try{if(onApplyRetiming(fresh.actions,{page:scope.page,device:model.device,scopeKey:scope.key,ids:[...scope.ids],mode:'sequence'})!==true){sequenceStatus.textContent='A sorrend nem alkalmazható.';return;}}
    catch{sequenceStatus.textContent='A sorrend nem alkalmazható.';return;}
    if(!disposed)reloadModel();
  });
  function reloadModel(){
    const current=context();staged.clear();clearChain();clearSequence();retimeMessage='';model=deriveSharedMotionTimeline(current);scope={page:current.page,key:current.scopeKey,ids:new Set(current.selection?.ids||[])};draw();
    update({mode:'idle',time:0,duration:model.duration,message:''});return model;
  }
  function start(at=0,run=true){
    if(disposed||!allowed()||staged.size||sequenceDraft)return;
    clearChain();onBeforePreview();preview.stop();reloadModel();if(model.reason)return;
    preview.start(model,getElement,{time:at,play:run});
  }
  function seekTo(value){
    if(!allowed()||!model?.duration||!Number.isFinite(value)||staged.size||sequenceDraft)return;
    if(preview.active){preview.seek(value);return;}
    start(value,false);
  }
  play.addEventListener('click',()=>start());
  pause.addEventListener('click',()=>preview.togglePause());
  stop.addEventListener('click',()=>preview.stop());
  seek.addEventListener('input',()=>seekTo(Number(seek.value)));
  marker.addEventListener('change',()=>{const entry=marker.value===''?null:markers[Number(marker.value)];if(entry)seekTo(entry.time);marker.value='';});
  zoom.addEventListener('change',setZoom);
  retimeCancel.addEventListener('click',()=>{if(disposed)return;preview.stop();staged.clear();retimeMessage='';for(const row of model?.rows||[])syncEditRow(row);update(preview.snapshot());});
  retimeApply.addEventListener('click',()=>{
    if(disposed||!staged.size||![...staged.keys()].every(editCurrent))return;
    const result=planSharedMotionRetiming(model,context(),staged,{canEditNode});
    if(result.reason){retimeMessage=result.reason;update(preview.snapshot());return;}
    preview.stop();
    try{if(onApplyRetiming(result.actions,{page:scope.page,device:model.device,scopeKey:scope.key,ids:[...scope.ids]})!==true){retimeMessage='A módosítás nem alkalmazható.';update(preview.snapshot());return;}}
    catch{retimeMessage='A módosítás nem alkalmazható.';update(preview.snapshot());return;}
    if(!disposed)reloadModel();
  });

  const visibility=()=>{if(!disposed){preview.stop();clearChain();}};
  const pagehide=()=>{if(!disposed){preview.stop();clearChain();}};
  const reducedQuery=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');reducedQuery?.addEventListener?.('change',visibility);
  doc.addEventListener('visibilitychange',visibility);doc.defaultView?.addEventListener('pagehide',pagehide);
  // Caller mounts this control synchronously, then refreshes it. Nothing runs
  // automatically from mounting, seeking is explicit and pauses the clock.
  reloadModel();queueMicrotask(()=>{if(!disposed){for(const row of model?.rows||[])syncEditRow(row);update(preview.snapshot());}});
  return {element,stop(){if(!disposed){preview.stop();chainPreview.stop();}},refresh(){if(disposed)return;preview.stop();reloadModel();},dispose(){disposed=true;sizeObserver?.disconnect();chainPreview.stop();preview.dispose();reducedQuery?.removeEventListener?.('change',visibility);doc.removeEventListener('visibilitychange',visibility);doc.defaultView?.removeEventListener('pagehide',pagehide);},snapshot:preview.snapshot};
}
