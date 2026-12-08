/* Mouse drag augments existing native touch/keyboard carousel navigation.
 * Transient state lives on the gesture and the real DOM track, never the model.
 * Delay capture until deliberate horizontal movement so image clicks, keyboard
 * activation, text selection and native touch scrolling keep their semantics. */
const threshold=8;
export function carouselDragIndex(start,nearest,dx,width,rtl){
  if(nearest!==start)return nearest;
  if(Math.abs(dx)<Math.max(24,Math.min(80,width*.2)))return nearest;
  return start+(dx*(rtl?1:-1)>0?1:-1);
}

export function createCarouselDragController(root,{selector,canStart,origin,move=()=>{},prepare,settle,eligible,editor=false}){
  const doc=root.ownerDocument,view=doc?.defaultView;
  if(!view||!doc.addEventListener)return {refresh(){}};
  let active=null,suppressed=null;
  const attached=track=>track.isConnected&&root.contains(track);
  const local=(event,track)=>event.target?.closest?.(selector)===track;
  const onClick=event=>{
    if(!suppressed||event.detail===0||!local(event,suppressed.track))return;
    if(event.pointerId>0&&event.pointerId!==suppressed.pointerId)return;
    suppressed=null;event.preventDefault();event.stopImmediatePropagation();
  };
  const detachListeners=()=>{
    doc.removeEventListener('pointermove',onMove,true);
    doc.removeEventListener('pointerup',onUp,true);
    doc.removeEventListener('pointercancel',onCancel,true);
    doc.removeEventListener('lostpointercapture',onLost,true);
    doc.removeEventListener('keydown',onKey,true);
    doc.removeEventListener('visibilitychange',onVisibility);
    view.removeEventListener('blur',onBlur);
  };
  const finish=(cancelled,event)=>{
    const state=active;if(!state||(event&&event.pointerId!==state.pointerId))return;
    active=null;detachListeners();
    const track=state.track;
    if(!state.dragging)return;
    suppressed={track,pointerId:state.pointerId};
    const connected=attached(track),plan=connected&&!cancelled?prepare(track,state):null;
    track.removeAttribute('data-carousel-dragging');
    try{if(track.hasPointerCapture?.(state.pointerId))track.releasePointerCapture(state.pointerId)}catch{/* a cancelled native pointer may already be released */}
    if(connected)settle(track,state,cancelled,plan);
  };
  function onMove(event){
    const state=active;if(!state||event.pointerId!==state.pointerId)return;
    if(!attached(state.track)||!(event.buttons&1)){finish(true,event);return}
    const dx=event.clientX-state.x,dy=event.clientY-state.y;
    if(!state.dragging){
      if(Math.abs(dy)>=threshold&&Math.abs(dy)>Math.abs(dx)){finish(true,event);return}
      if(Math.abs(dx)<threshold||Math.abs(dx)<=Math.abs(dy))return;
      state.dragging=true;state.track.setAttribute('data-carousel-dragging','');
      try{state.track.setPointerCapture?.(state.pointerId)}catch{/* document listeners still follow the pointer */}
    }
    event.preventDefault();state.dx=dx;move(state.track,state);
  }
  function onUp(event){finish(false,event)}
  function onCancel(event){finish(true,event)}
  function onLost(event){if(active?.dragging&&event.target===active.track)finish(true,event)}
  function onKey(event){if(event.key==='Escape'&&active){if(active.dragging){event.preventDefault();event.stopImmediatePropagation()}finish(true)}}
  function onVisibility(){if(doc.hidden)finish(true)}
  function onBlur(){finish(true)}
  root.addEventListener('click',onClick,true);
  root.addEventListener('dragstart',event=>{if(active&&local(event,active.track))event.preventDefault()},true);
  root.addEventListener('pointerdown',event=>{
    if(active)finish(true);
    suppressed=null;
    if(event.pointerType!=='mouse'||event.isPrimary===false||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const track=event.target?.closest?.(selector);
    if(!track||!attached(track)||!eligible(track)||!canStart(track,event.target))return;
    // A native scrollbar remains draggable. Screen pixels may be scaled by
    // the Editor canvas, so compare against the scaled client box.
    if(event.target===track){
      const rect=track.getBoundingClientRect(),sx=track.offsetWidth?rect.width/track.offsetWidth:1,sy=track.offsetHeight?rect.height/track.offsetHeight:1;
      const left=rect.left+track.clientLeft*sx,top=rect.top+track.clientTop*sy;
      if(event.clientX<left||event.clientX>left+track.clientWidth*sx||event.clientY<top||event.clientY>top+track.clientHeight*sy)return;
    }
    if(editor)event.stopPropagation();
    active={track,pointerId:event.pointerId,x:event.clientX,y:event.clientY,dx:0,dragging:false,...origin(track)};
    doc.addEventListener('pointermove',onMove,{capture:true,passive:false});
    doc.addEventListener('pointerup',onUp,true);
    doc.addEventListener('pointercancel',onCancel,true);
    doc.addEventListener('lostpointercapture',onLost,true);
    doc.addEventListener('keydown',onKey,true);
    doc.addEventListener('visibilitychange',onVisibility);
    view.addEventListener('blur',onBlur);
  });
  const refresh=()=>{
    if(active)finish(true);
    for(const track of root.querySelectorAll(selector))track.toggleAttribute('data-carousel-drag-ready',eligible(track));
  };
  refresh();return {refresh};
}
