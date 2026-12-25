import {authorReducedMotion} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=z';
/* An opt-in rotation controller for the existing native scroll-snap carousel.
 * State belongs to the actual DOM instance, not a document/node ID; a fresh
 * authored snapshot never inherits another page's runtime state. No persisted
 * Page Model mutation or provider call occurs here. */
export const CAROUSEL_ROTATION_SECONDS=Object.freeze(['5','8','12','20']);
const trackSelector='.creator-carousel[role="region"][data-carousel-rotate]';
const buttonSelector='button[data-carousel-rotation]';
const startLabel='Automatikus lapozás indítása',stopLabel='Automatikus lapozás leállítása';
const reducedLabel='Automatikus lapozás kikapcsolva (csökkentett mozgás)';
const allowedSeconds=value=>typeof value==='string'&&CAROUSEL_ROTATION_SECONDS.includes(value);
const pillsFor=track=>track.previousElementSibling?.matches('.creator-carousel-pills[data-carousel-pills]')?track.previousElementSibling:null;
const controlsFor=track=>track.nextElementSibling?.matches('.creator-carousel-controls')?track.nextElementSibling:null;
const buttonFor=track=>{
  const button=(pillsFor(track)||track).previousElementSibling;
  return button?.matches(buttonSelector)&&button.getAttribute('aria-controls')===track.id?button:null;
};
const trackForButton=button=>{
  const next=button.nextElementSibling;
  const track=next?.matches('.creator-carousel-pills[data-carousel-pills]')?next.nextElementSibling:next;
  return track?.matches(trackSelector)&&buttonFor(track)===button?track:null;
};
const trackForInteraction=target=>{
  const track=target?.closest?.(trackSelector);if(track)return track;
  const controls=target?.closest?.('.creator-carousel-controls');
  if(controls?.previousElementSibling?.matches(trackSelector))return controls.previousElementSibling;
  const pills=target?.closest?.('.creator-carousel-pills[data-carousel-pills]');
  if(pills?.nextElementSibling?.matches(trackSelector))return pills.nextElementSibling;
  return null;
};

// A track which is off-screen/hidden at the deadline does not advance. This
// avoids unexpected background motion and doesn't scroll the page into view.
function visibleInViewport(track,view){
  if(track.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})===false)return false;
  const rect=track.getBoundingClientRect();
  return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.right>0&&rect.top<view.innerHeight&&rect.left<view.innerWidth;
}

/** Install once per interaction root; refresh after a renderer redraw. The
 * public renderer may preserve the exact track element across a breakpoint.
 * Detached tracks are stopped immediately on refresh and remain stopped if
 * subsequently restored. New unrelated tracks always start from authored
 * settings. Editor/draft previews start paused and require an explicit Play. */
export function createCarouselRotationController(root,{figures,position,scrollTo,updateStatus,editor=false,adapter={}}){
  const api={trackSelector,buttonFor,trackForButton,trackForInteraction,
    statusFor:track=>controlsFor(track)?.querySelector('[data-carousel-status]'),
    entered:track=>[track,pillsFor(track),controlsFor(track)].some(el=>el?.matches(':hover,:focus-within')),
    wraps:track=>track.dataset.carouselWrap==='1',...adapter};
  const doc=root.ownerDocument,view=doc?.defaultView;
  if(!view||typeof view.setTimeout!=='function')return {refresh(){},stop(){}};
  const media=view.matchMedia?.('(prefers-reduced-motion: reduce)');
  const states=new WeakMap();let mounted=new Set();
  const isReduced=()=>authorReducedMotion(root)||Boolean(media?.matches);
  const attached=state=>state.track.isConnected&&root.contains(state.track)&&api.buttonFor(state.track)===state.button&&
    state.track.dataset.carouselRotate===state.seconds&&figures(state.track).length>1;
  const paint=state=>{
    const reduced=isReduced();
    state.button.hidden=false;state.button.disabled=reduced;
    const label=reduced?reducedLabel:state.running?stopLabel:startLabel;
    if(state.button.textContent!==label)state.button.textContent=label;
    // Automatic changes should not flood a screen reader with live updates.
    // Manual navigation switches the region back to the existing polite mode.
    api.statusFor(state.track)?.setAttribute('aria-live',state.running?'off':'polite');
    state.track.toggleAttribute('data-carousel-rotating',state.running);
  };
  const clear=state=>{if(state.timer!==null){view.clearTimeout(state.timer);state.timer=null}};
  const halt=state=>{clear(state);state.running=false;paint(state)};
  const stop=track=>{const state=states.get(track);if(state)halt(state)};
  const schedule=state=>{
    clear(state);if(!state.running)return;
    state.timer=view.setTimeout(()=>{
      state.timer=null;
      if(!state.running)return;
      if(!attached(state)||doc.hidden||isReduced()){halt(state);return}
      if(visibleInViewport(state.track,view)){
        const slides=figures(state.track),index=position(state.track,slides),last=slides.length-1;
        if(!Number.isInteger(index)||index<0||index>last){halt(state);return}
        if(index===last&&!api.wraps(state.track)){halt(state);return}
        // Wrap is an instant jump rather than a sweep across every slide.
        scrollTo(state.track,index===last?0:index+1,{instant:index===last,automatic:true});
        updateStatus(state.track);
      }
      schedule(state);
    },Number(state.seconds)*1000);
  };
  const play=(state,{explicit=false}={})=>{
    if(isReduced()||doc.hidden||!attached(state)){halt(state);return}
    state.running=true;paint(state);
    if(explicit&&!api.wraps(state.track)){
      const slides=figures(state.track);
      if(position(state.track,slides)===slides.length-1){scrollTo(state.track,0,{instant:true,automatic:true});updateStatus(state.track)}
    }
    schedule(state);
  };
  const refresh=()=>{
    const next=new Set();
    for(const track of root.querySelectorAll(api.trackSelector)){
      const button=api.buttonFor(track),seconds=track.dataset.carouselRotate;
      if(!button||!allowedSeconds(seconds)||figures(track).length<2)continue;
      let state=states.get(track);
      if(state&&(state.button!==button||state.seconds!==seconds)){halt(state);state=null}
      if(!state){
        state={track,button,seconds,running:false,timer:null};states.set(track,state);
        // The markup explicitly identifies preview/editor contexts, which
        // must never start unless a user presses the Play control.
        if(!editor&&track.dataset.carouselRotateManual!=='1'&&!api.entered(state.track))play(state);
      }
      if(isReduced()||doc.hidden)halt(state);else paint(state);
      next.add(track);
    }
    for(const track of mounted)if(!next.has(track))stop(track);
    mounted=next;
  };
  const stopAll=()=>{for(const track of mounted)stop(track)};
  root.addEventListener('click',event=>{
    const button=event.target?.closest?.(buttonSelector),track=button&&api.trackForButton(button);
    if(!track||!root.contains(track)||button.disabled)return;
    const state=states.get(track);if(!state)return;
    if(state.running)halt(state);else play(state,{explicit:true});
  });
  const stopInteraction=event=>{
    const track=api.trackForInteraction(event.target);
    if(track&&root.contains(track))stop(track);
  };
  // The rotation button itself is excluded so pointing/focusing it does not
  // silently invert the action just before the user's click.
  root.addEventListener('focusin',stopInteraction);
  root.addEventListener('pointerover',event=>{if(event.pointerType==='mouse'||event.pointerType==='pen')stopInteraction(event)});
  root.addEventListener('pointerdown',stopInteraction);
  root.addEventListener('wheel',stopInteraction,{passive:true});
  root.addEventListener('keydown',stopInteraction);
  // The Editor mounts short-lived disconnected content hosts. Their timers
  // check attachment/preference/visibility before any movement, so avoid a
  // permanent document listener for every Editor node render.
  if(!editor){
    media?.addEventListener?.('change',()=>{stopAll();refresh()});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stopAll()});
    view.addEventListener('pagehide',stopAll);
  }
  refresh();return {refresh,stop};
}
