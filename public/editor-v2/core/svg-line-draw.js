import {reserveMotionSlot} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {isAllowlistedMotionStyle,isSvgVectorName,isSvgMorphName,isSvgPathMotionName} from './motion-style.js?v=20261205-motion-components-v1&yts=L';
import {outlineIconPathCount,outlineIconMorphPair} from './outline-icon.js?v=20261222-res013-font-registry-v2&yts=L';

// Only the code-owned built-in outline paths are eligible. Uploaded SVGs and
// official marks remain inert images; no arbitrary markup is fetched/parsed.
const LIMITS=Object.freeze({nodes:16,paths:64,perIcon:4});
const TRAVEL_PATHS=Object.freeze({
 'sanci-entry-svg-arc':'M -16 8 C -16 -12 -3 -12 0 0',
 'sanci-entry-svg-orbit':'M 0 0 C 13 -15 25 -2 0 0 C -25 2 -13 15 0 0'
});
function travelFrames(surface,name){
 const intensity=siteMotionFactor(surface);
 if(!Object.hasOwn(TRAVEL_PATHS,name))return null;
 const shape=surface.ownerDocument.createElementNS('http://www.w3.org/2000/svg','path');shape.setAttribute('d',TRAVEL_PATHS[name]);
 if(typeof shape.getTotalLength!=='function'||typeof shape.getPointAtLength!=='function')return null;
 const length=shape.getTotalLength();if(!Number.isFinite(length)||length<=0||length>160)return null;
 const frames=[];
 // Arc-length sampled from the actual original SVG curve, not a straight
 // translate or user-supplied path. Bounded and neutral at the destination.
 for(let i=0;i<=24;i++){const point=shape.getPointAtLength(length*i/24);if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||Math.abs(point.x)>32||Math.abs(point.y)>32)return null;frames.push({offset:i/24,transform:`translate(${(point.x*intensity).toFixed(3)}px,${(point.y*intensity).toFixed(3)}px)`});}
 frames[24].transform='translate(0px,0px)';return frames;
}
export function svgDrawPlan(node,style,timeline){
 if(timeline||node?.type!=='icon'||node.props?.iconVariant!=='outline'||node.props?.iconAssetId||!isSvgVectorName(style?.animationName))return null;
 const count=outlineIconPathCount(node.props.icon);if(!count||count>LIMITS.perIcon)return null;
 const morph=isSvgMorphName(style.animationName)?outlineIconMorphPair(node.props.icon):null;
 if(isSvgMorphName(style.animationName)&&!morph)return null;
 const travel=isSvgPathMotionName(style.animationName)&&Object.hasOwn(TRAVEL_PATHS,style.animationName)?style.animationName:null;
 if(isSvgPathMotionName(style.animationName)&&!travel)return null;
 return {count,morph,travel,duration:isAllowlistedMotionStyle('animationDuration',style.animationDuration)?parseInt(style.animationDuration,10):280,
  delay:style.motionTrigger==='in-view'?0:isAllowlistedMotionStyle('animationDelay',style.animationDelay)?parseInt(style.animationDelay,10):0,
  easing:isAllowlistedMotionStyle('animationTimingFunction',style.animationTimingFunction)?style.animationTimingFunction:'ease-out',trigger:style.motionTrigger==='in-view'?'in-view':'on-load'};
}
export function playSvgLineDraw(surface,plan,{canRun=()=>true}={}){
 if(!surface?.isConnected||!surface.matches?.('svg.creator-outline-icon')||!plan||!canRun())return null;
 const targets=[...surface.children];if(targets.length!==plan.count||targets.some(path=>!path.matches('path[pathLength="1"]')||typeof path.animate!=='function'))return null;
 const animations=[];let done=false,paused=false;
 const pathD=value=>`path("${value}")`;
 if(plan.morph&&(targets.length!==1||targets[0].getAttribute('d')!==plan.morph.to||!surface.ownerDocument.defaultView?.CSS?.supports?.('d',pathD(plan.morph.from))||!surface.ownerDocument.defaultView?.CSS?.supports?.('d',pathD(plan.morph.to))))return null;
 const restore=()=>{if(done)return;done=true;for(const value of animations)try{value.cancel()}catch{}};
 try{
  if(plan.travel){
   if(typeof surface.animate!=='function')return null;
   const frames=travelFrames(surface,plan.travel);if(!frames)return null;
   const animation=surface.animate(frames,{duration:plan.duration,delay:plan.delay,easing:plan.easing,iterations:1,fill:'backwards'});animation.finished?.catch(()=>{});animations.push(animation);
  }else{
  const active=targets.length===1?plan.duration:Math.max(1,Math.round(plan.duration*.65)),stagger=targets.length===1?0:(plan.duration-active)/(targets.length-1);
  for(const [index,path] of targets.entries()){
   if(!canRun()||typeof path.getTotalLength!=='function'||!Number.isFinite(path.getTotalLength())||path.getTotalLength()<=0){restore();return null;}
   const frames=plan.morph?[{d:pathD(plan.morph.from)},{d:pathD(plan.morph.to)}]:[{strokeDasharray:'1',strokeDashoffset:'1'},{strokeDasharray:'1',strokeDashoffset:'0'}];
   const animation=path.animate(frames,{duration:active,delay:plan.delay+Math.round(index*stagger),easing:plan.easing,iterations:1,fill:'backwards'});
   animation.finished?.catch(()=>{});animations.push(animation);
  }
  }
 }catch{restore();return null;}
 const finished=Promise.allSettled(animations.map(value=>value.finished)).then(restore);
 return{finished,cancel:restore,get playState(){return done?'finished':paused?'paused':'running';},get pending(){return !done&&animations.some(value=>value.pending);},pause(){if(done)return;try{for(const value of animations)value.pause();paused=true}catch{restore()}},play(){if(done||!canRun()){restore();return;}try{for(const value of animations)value.play();paused=false}catch{restore()}}};
}
export function mountPublishedSvgDraw(root,page,device,{resolveStyle,resolveTimeline}={}){
 const doc=root?.ownerDocument,win=doc?.defaultView;if(!doc||typeof resolveStyle!=='function'||typeof resolveTimeline!=='function')return ()=>{};
 const media=win?.matchMedia?.('(prefers-reduced-motion: reduce)'),active=new Map(),pending=new Map(),leases=new Map();let disposed=false,observer=null,nodes=0,paths=0;
 const runnable=()=>!disposed&&!doc.hidden&&!authorReducedMotion(root)&&!media?.matches;
 const stop=element=>{pending.delete(element);observer?.unobserve(element);active.get(element)?.cancel();active.delete(element);leases.get(element)?.();leases.delete(element);};
 const stopAll=()=>{for(const element of [...pending.keys(),...active.keys()])stop(element);};
 const start=(element,plan)=>{pending.delete(element);observer?.unobserve(element);if(!runnable()||!root.contains(element)||element.contains(doc.activeElement)||element.closest('[hidden]')||!element.getClientRects().length||win?.getComputedStyle?.(element).visibility==='hidden')return;const surface=element.querySelector('svg.creator-outline-icon');const release=reserveMotionSlot(doc,device);if(!release)return;let animation;try{animation=playSvgLineDraw(surface,plan,{canRun:runnable})}catch{release();return}if(!animation){release();return}leases.set(element,release);active.set(element,animation);animation.finished.then(()=>{if(active.get(element)===animation){active.delete(element);leases.delete(element);release()}});};
 try{if(typeof win?.IntersectionObserver==='function')observer=new win.IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&pending.has(entry.target))start(entry.target,pending.get(entry.target))});}catch{}
 for(const element of root.querySelectorAll('.visual-editor-node[data-node-id]')){
  const id=element.dataset.nodeId,node=Object.hasOwn(page?.nodes||{},id)?page.nodes[id]:null;if(!node||element.closest('[hidden]'))continue;let plan;try{plan=svgDrawPlan(node,resolveStyle(node,device),resolveTimeline(node,device));}catch{continue;}
  if(!plan||nodes>=LIMITS.nodes||paths+plan.count>LIMITS.paths||!runnable())continue;
  if(plan.trigger==='in-view'&&!observer)continue;nodes++;paths+=plan.count;
  if(plan.trigger==='in-view'){pending.set(element,plan);observer.observe(element);}else start(element,plan);
 }
 const reduce=e=>{if(e.matches)stopAll()},hide=()=>{if(doc.hidden)stopAll()},focus=e=>{for(const element of [...pending.keys(),...active.keys()])if(element.contains(e.target))stop(element);};
 media?.addEventListener?.('change',reduce);doc.addEventListener('visibilitychange',hide);root.addEventListener('focusin',focus);root.addEventListener('pointerdown',focus,true);win?.addEventListener?.('pagehide',stopAll);
 return ()=>{disposed=true;stopAll();observer?.disconnect();media?.removeEventListener?.('change',reduce);doc.removeEventListener('visibilitychange',hide);root.removeEventListener('focusin',focus);root.removeEventListener('pointerdown',focus,true);win?.removeEventListener?.('pagehide',stopAll);};
}
