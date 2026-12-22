import {deriveSharedMotionTimeline,createSharedMotionPreview,SHARED_MOTION_ZOOMS} from '../core/shared-motion-timeline.js?v=20261222-res013-font-registry-v1';
const deviceLabels={desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'};
const ms=value=>Math.round(value)+' ms';
export function createSharedMotionTimeline({getContext,getElement,prefersReducedMotion=()=>false,onBeforePreview=()=>{},document:doc=globalThis.document}){
  const element=doc.createElement('section');element.className='shared-motion-timeline';element.dataset.sharedMotionTimeline='1';
  const create=(tag,text,className)=>{const item=doc.createElement(tag);if(text!==undefined)item.textContent=text;if(className)item.className=className;return item;};
  const title=create('h3','Közös kulcskockás idővonal');element.append(title);
  const help=create('p','Az alkalmazott egyéni idővonalak közös időtengelyen, rétegsorrendben. A késleltetés, az időtartam, a szegmensgörbék, az ismétlések és a kulcskockák a nézethez tartoznak; a határpont a következő lejátszás kezdete. Az előnézet minden indítást közös nullpontról mutat, a görgetéshez kötött publikált indítást nem szimulálja. Nem módosítja a dokumentumot.','content-field-help');element.append(help);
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
  const status=create('p','', 'content-field-help');status.dataset.sharedMotionStatus='1';status.setAttribute('role','status');status.setAttribute('aria-live','polite');element.append(status);
  let model=null,scope=null,markers=[],playheads=[],disposed=false,lastMode=null,lastMessage=null,lastTransport=null,lastCursor=null;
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
  function statusText(snapshot){
    if(prefersReducedMotion())return 'A csökkentett mozgás beállítása miatt a közös előnézet nem indítható.';
    if(model?.reason)return model.reason;
    return snapshot.message||({playing:'A közös előnézet fut.',paused:'A közös idővonal szünetel. A pozíció módosítható.',ended:'A közös előnézet befejeződött; a statikus tartalom megmarad.',idle:'Álló vászon · csak külön indításra mozog.',error:'A közös előnézet nem érhető el.'}[snapshot.mode]||'');
  }
  function update(snapshot){
    const enabled=allowed()&&Boolean(model?.duration)&&!model.reason;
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
    tracks.replaceChildren();marker.replaceChildren();markers=[];playheads=[];lastCursor=null;lastTransport=null;
    const placeholder=create('option','Válassz kulcskockát');placeholder.value='';marker.append(placeholder);marker.value='';
    if(!model||model.reason||!model.duration){scroll.hidden=true;return;}
    scroll.hidden=false;
    const scale=create('div',undefined,'shared-motion-ruler');
    for(let i=0;i<5;i++){const tick=create('span',ms(model.duration*i/4));scale.append(tick);}tracks.append(scale);
    for(const [index,row] of model.rows.entries()){
      const container=create('div',undefined,'shared-motion-row');container.dataset.sharedMotionTrack=row.id;
      const label=create('strong',row.label,'shared-motion-track-label');container.append(label);
      const summary=create('small',ms(row.start)+' – '+ms(row.end)+' · '+(row.activeTracks.join(', ')||'Semleges értékek')+(row.inherited?' · Örökölt: '+(deviceLabels[row.source]||row.source):'')+(row.timeline.trigger==='scroll-progress'?' · Görgetés: '+row.timeline.scrollRange.start+'% → '+row.timeline.scrollRange.end+'% (itt időalapú előnézet)':row.timeline.trigger==='in-view-replay'?' · Visszagörgetéskor ismét (itt egy indítás)':'' )+(row.timeline.easing==='custom'?' · Egyéni Bézier':'')+(row.timeline.frames.some(frame=>frame.segment)?' · Szegmensgörbék':'')+(row.timeline.playback?` · ${row.timeline.playback.iterations}× (${{normal:'előre',reverse:'visszafelé',alternate:'oda-vissza','alternate-reverse':'visszafelé induló oda-vissza'}[row.timeline.playback.direction]})`:''),'shared-motion-track-summary');container.append(summary);
      const strip=create('div',undefined,'shared-motion-strip');strip.setAttribute('aria-hidden','true');
      const bar=create('span',undefined,'shared-motion-bar');bar.style.left=row.start/model.duration*100+'%';bar.style.width=(row.end-row.start)/model.duration*100+'%';strip.append(bar);
      for(const frame of row.markers){
        const iteration=frame.iteration?`${frame.iteration}. lejátszás · `:'';
        const point=create('span',undefined,'shared-motion-marker');point.style.left=frame.time/model.duration*100+'%';point.title=iteration+frame.offset+'% · '+ms(frame.time);strip.append(point);
        markers.push({id:row.id,label:(index+1)+'. '+row.label+' · '+iteration+frame.offset+'% · '+ms(frame.time),time:frame.time,order:index,offset:frame.offset});
      }
      const line=create('span',undefined,'shared-motion-playhead');strip.append(line);playheads.push(line);
      container.append(strip);tracks.append(container);
    }
    markers.sort((a,b)=>a.time-b.time||a.order-b.order||a.offset-b.offset);
    for(const [index,entry] of markers.entries()){const option=create('option',entry.label);option.value=String(index);marker.append(option);}
    setZoom();
    // Initial draw can occur before the element is mounted.
    queueMicrotask(()=>{if(!disposed)setZoom()});
  }
  function reloadModel(){
    const current=context();model=deriveSharedMotionTimeline(current);scope={page:current.page,ids:new Set(current.selection?.ids||[])};draw();
    update({mode:'idle',time:0,duration:model.duration,message:''});return model;
  }
  function start(at=0,run=true){
    if(disposed||!allowed())return;
    onBeforePreview();preview.stop();reloadModel();if(model.reason)return;
    preview.start(model,getElement,{time:at,play:run});
  }
  function seekTo(value){
    if(!allowed()||!model?.duration||!Number.isFinite(value))return;
    if(preview.active){preview.seek(value);return;}
    start(value,false);
  }
  play.addEventListener('click',()=>start());
  pause.addEventListener('click',()=>preview.togglePause());
  stop.addEventListener('click',()=>preview.stop());
  seek.addEventListener('input',()=>seekTo(Number(seek.value)));
  marker.addEventListener('change',()=>{const entry=marker.value===''?null:markers[Number(marker.value)];if(entry)seekTo(entry.time);marker.value='';});
  zoom.addEventListener('change',setZoom);
  const visibility=()=>{if(!disposed)preview.stop();};
  const pagehide=()=>{if(!disposed)preview.stop();};
  doc.addEventListener('visibilitychange',visibility);doc.defaultView?.addEventListener('pagehide',pagehide);
  // Caller mounts this control synchronously, then refreshes it. Nothing runs
  // automatically from mounting, seeking is explicit and pauses the clock.
  reloadModel();queueMicrotask(()=>{if(!disposed)update(preview.snapshot());});
  return {element,stop(){if(!disposed)preview.stop();},refresh(){if(disposed)return;preview.stop();reloadModel();},dispose(){disposed=true;sizeObserver?.disconnect();preview.dispose();doc.removeEventListener('visibilitychange',visibility);doc.defaultView?.removeEventListener('pagehide',pagehide);},snapshot:preview.snapshot};
}
