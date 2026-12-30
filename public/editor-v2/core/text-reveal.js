import {reserveMotionSlot} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
// Original finite text effects. The Page Model stores only a normal typed
// animation preset; this runtime never changes content or authored geometry.
import {isTextRevealName,isTextRevealNodeType,isAllowlistedMotionStyle} from './motion-style.js?v=20261205-motion-components-v1&yts=L';
export const TEXT_REVEAL_LIMITS=Object.freeze({maxTextLength:220,maxSegments:64,maxNodes:16,maxPageSegments:256});
export function textRevealPlan(node,style,timeline){
  if(timeline||!isTextRevealNodeType(node?.type)||node.accessibility?.decorative===true||node.children?.length||
    !isTextRevealName(style?.animationName)||typeof node.props?.text!=='string')return null;
  const text=node.props.text;
  if(!text.trim()||text.length>TEXT_REVEAL_LIMITS.maxTextLength||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))return null;
  const mode=style.animationName==='sanci-entry-line-reveal'?'line':style.animationName==='sanci-entry-character-reveal'?'character':'word';
  let pieces;
  try{
    if(mode!=='character')pieces=text.split(/(\s+)/u).filter(Boolean);
    else if(typeof Intl.Segmenter==='function')pieces=Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text),entry=>entry.segment);
    else return null; // Never split grapheme clusters on older browsers.
  }catch{return null;}
  const count=pieces.filter(piece=>!/^\s+$/u.test(piece)).length;
  if(!count||count>TEXT_REVEAL_LIMITS.maxSegments)return null;
  const duration=isAllowlistedMotionStyle('animationDuration',style.animationDuration)?parseInt(style.animationDuration,10):280;
  const delay=style.motionTrigger==='in-view'?0:isAllowlistedMotionStyle('animationDelay',style.animationDelay)?parseInt(style.animationDelay,10):0;
  const easing=isAllowlistedMotionStyle('animationTimingFunction',style.animationTimingFunction)?style.animationTimingFunction:'ease-out';
  return {text,pieces,count,mode,duration,delay,easing,trigger:style.motionTrigger==='in-view'?'in-view':'on-load'};
}

// Preserve the exact original native Text node. A short-lived accessible
// original plus aria-hidden visual segments allows assistive technology to
// read the logical text once. Restore the original node on every end/cancel.
// An unavailable API, complex/edited DOM or failed animation stays static.
// Measure the actual unmodified text ranges before adding any spans. Only
// a horizontal, single-column, axis-aligned layout is safe to group; native
// wrapping, zoom and proportional fonts are respected. Ambiguous wrapped
// words, rotation/skew/perspective or unsupported Range stay static.
export function measureTextRevealLines(surface,textNode,plan){
  const doc=surface?.ownerDocument,win=doc?.defaultView;
  if(plan?.mode!=='line'||!doc?.createRange||!win?.getComputedStyle||typeof win.DOMMatrixReadOnly!=='function')return null;
  try{
    if(win.getComputedStyle(surface).writingMode!=='horizontal-tb')return null;
    for(let element=surface;element;element=element.parentElement){
      const style=win.getComputedStyle(element),rotate=style.rotate;
      if(rotate&&rotate!=='none'&&rotate!=='0deg')return null;
      if(style.transform&&style.transform!=='none'){
        const matrix=new win.DOMMatrixReadOnly(style.transform);
        if(!matrix.is2D||Math.abs(matrix.b)>.0001||Math.abs(matrix.c)>.0001||matrix.a<=0||matrix.d<=0)return null;
      }
    }
    const range=doc.createRange(),groups=[];let cursor=0,lastTop=null,line=0;
    for(const piece of plan.pieces){
      const start=cursor;cursor+=piece.length;if(/^\s+$/u.test(piece))continue;
      range.setStart(textNode,start);range.setEnd(textNode,cursor);
      const rects=Array.from(range.getClientRects()).filter(rect=>rect.width>0&&rect.height>0);
      if(rects.length!==1)return null;const top=rects[0].top;
      if(!Number.isFinite(top))return null;
      const tolerance=Math.max(1,Math.min(3,rects[0].height*.12));
      if(lastTop===null)lastTop=top;
      else if(top<lastTop-tolerance)return null;
      else if(top>lastTop+tolerance){line++;lastTop=top;}
      groups.push(line);
    }
    range.detach?.();
    return groups.length===plan.count?{groups,count:line+1}:null;
  }catch{return null;}
}
export function playTextReveal(surface,plan,{canRun=()=>true}={}){
  if(!surface?.isConnected||!plan||!canRun()||surface.isContentEditable||surface.childNodes.length!==1)return null;
  const original=surface.firstChild,doc=surface.ownerDocument;
  if(original?.nodeType!==3||original.data!==plan.text||!doc?.createElement)return null;
  const lines=plan.mode==='line'?measureTextRevealLines(surface,original,plan):null;if(plan.mode==='line'&&!lines)return null;
  const accessible=doc.createElement('span');accessible.className='creator-text-reveal-accessible';accessible.textContent=original.data;
  accessible.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none;';
  const visual=doc.createElement('span');visual.dataset.creatorTextReveal='1';visual.setAttribute('aria-hidden','true');
  const targets=[];
  for(const piece of plan.pieces){
    if(/^\s+$/u.test(piece)){visual.append(doc.createTextNode(piece));continue;}
    const span=doc.createElement('span');span.dataset.creatorTextRevealSegment='1';span.textContent=piece;visual.append(span);targets.push(span);
  }
  if(targets.length!==plan.count||targets.some(span=>typeof span.animate!=='function'))return null;
  let done=false,paused=false,resizeObserver=null;const animations=[],win=doc.defaultView;
  const initialWidth=lines?surface.getBoundingClientRect().width:0;
  const restore=()=>{
    if(done)return;done=true;resizeObserver?.disconnect();if(lines){doc.fonts?.removeEventListener?.('loadingdone',restore);win?.removeEventListener?.('resize',restore);}
    for(const animation of animations)try{animation.cancel()}catch{}
    // If the actual surface changed, do not overwrite new content.
    if(surface.childNodes.length===2&&surface.firstChild===accessible&&surface.lastChild===visual)surface.replaceChildren(original);
  };
  surface.replaceChildren(accessible,visual);
  try{
    const groups=lines?.count??plan.count,active=groups===1?plan.duration:Math.max(1,Math.round(plan.duration*.6)),stagger=groups===1?0:(plan.duration-active)/(groups-1);
    for(const [index,span] of targets.entries()){
      if(!canRun()){restore();return null;}
      const animation=span.animate([{opacity:1-siteMotionFactor(surface)},{opacity:1}],{duration:active,delay:plan.delay+Math.round((lines?.groups[index]??index)*stagger),easing:plan.easing,fill:'backwards',iterations:1});
      if(!animation){restore();return null;}animation.finished?.catch(()=>{});animations.push(animation);
    }
  }catch{restore();return null;}
  if(lines){
    // Breakpoint changes, a resizing Inspector and a late font can all change
    // real line wrapping. Cancel rather than retain offsets measured for a
    // previous layout; no geometry/animation state is persisted.
    if(typeof win?.ResizeObserver==='function')try{resizeObserver=new win.ResizeObserver(()=>{if(Math.abs(surface.getBoundingClientRect().width-initialWidth)>1)restore();});resizeObserver.observe(surface);}catch{}
    doc.fonts?.addEventListener?.('loadingdone',restore);win?.addEventListener?.('resize',restore);
  }
  const finished=Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>restore());
  return {mode:plan.mode,finished,cancel:restore,get playState(){return done?'finished':paused?'paused':'running';},get pending(){return !done&&animations.some(animation=>animation.pending);},
    pause(){if(done)return;try{for(const animation of animations)animation.pause();paused=true}catch{restore()}},
    play(){if(done||!canRun()){restore();return;}try{for(const animation of animations)animation.play();paused=false}catch{restore()}}};
}

export function mountPublishedTextReveal(root,page,device,{resolveStyle,resolveTimeline}={}){
  const doc=root?.ownerDocument,win=doc?.defaultView;
  if(!doc||typeof resolveStyle!=='function'||typeof resolveTimeline!=='function')return ()=>{};
  const media=win?.matchMedia?.('(prefers-reduced-motion: reduce)'),active=new Map(),pending=new Map(),leases=new Map();
  let disposed=false,observer=null,nodes=0,segments=0;
  const runnable=()=>!disposed&&!doc.hidden&&!authorReducedMotion(root)&&!media?.matches;
  const stop=element=>{pending.delete(element);observer?.unobserve(element);active.get(element)?.cancel();active.delete(element);leases.get(element)?.();leases.delete(element);};
  const stopAll=()=>{for(const element of [...pending.keys(),...active.keys()])stop(element);};
  const start=(element,plan)=>{
    pending.delete(element);observer?.unobserve(element);
    if(!runnable()||!root.contains(element)||element.contains(doc.activeElement))return;
    const release=reserveMotionSlot(doc,device);if(!release)return;
    let value;try{value=playTextReveal(element,plan,{canRun:runnable})}catch{release();return}if(!value){release();return}
    leases.set(element,release);active.set(element,value);value.finished.then(()=>{if(active.get(element)===value){active.delete(element);leases.delete(element);release()}});
  };
  try{if(typeof win?.IntersectionObserver==='function')observer=new win.IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&pending.has(entry.target))start(entry.target,pending.get(entry.target));});}catch{}
  for(const element of root.querySelectorAll('.visual-editor-node[data-node-id]')){
    const id=element.dataset.nodeId,node=Object.hasOwn(page?.nodes||{},id)?page.nodes[id]:null;
    if(!node||element.hidden||element.getAttribute('aria-hidden')==='true')continue;let plan;try{plan=textRevealPlan(node,resolveStyle(node,device),resolveTimeline(node,device));}catch{continue;}
    if(!plan||nodes>=TEXT_REVEAL_LIMITS.maxNodes||segments+plan.count>TEXT_REVEAL_LIMITS.maxPageSegments)continue;
    if(!runnable())continue;
    nodes++;segments+=plan.count;
    const surface=element.querySelector(':scope > .public-plain-text-clamp')||element;
    if(plan.trigger==='in-view'&&observer){pending.set(surface,plan);observer.observe(surface);}else start(surface,plan);
  }
  const motionChange=event=>{if(event.matches)stopAll();};
  const hide=()=>{if(doc.hidden)stopAll();};
  const resize=()=>{for(const [element,value] of active)if(value.mode==='line')stop(element);};
  const focus=event=>{for(const element of [...pending.keys(),...active.keys()])if(element.contains(event.target))stop(element);};
  media?.addEventListener?.('change',motionChange);doc.addEventListener('visibilitychange',hide);root.addEventListener('focusin',focus);root.addEventListener('pointerdown',focus,true);win?.addEventListener?.('pagehide',stopAll);win?.addEventListener?.('resize',resize);
  return ()=>{disposed=true;stopAll();observer?.disconnect();media?.removeEventListener?.('change',motionChange);doc.removeEventListener('visibilitychange',hide);root.removeEventListener('focusin',focus);root.removeEventListener('pointerdown',focus,true);win?.removeEventListener?.('pagehide',stopAll);win?.removeEventListener?.('resize',resize);};
}
