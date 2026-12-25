import {authorReducedMotion} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=C';
import {isPanelMotionName} from './motion-style.js?v=20261225-native-panel-v1&yts=C';

// A details element owns its native open state. Motion observes that state;
// it never intercepts Summary, changes `open`, or creates hidden copies.
const initialized=new WeakSet();
const motionNames=new Set(['creator-tab-panel-fade','creator-tab-panel-rise']);
export function activateDisclosurePanelMotion(root){
 const view=root?.ownerDocument?.defaultView;
 if(!root?.querySelectorAll||root.closest?.('.node-content')||typeof view?.matchMedia!=='function')return;
 for(const group of root.querySelectorAll('.creator-accordion[data-creator-disclosure-motion]')){
  const motion=group.dataset?.creatorDisclosureMotion;if(!isPanelMotionName(motion)||motion==='none')continue;
  for(const detail of group.querySelectorAll(':scope > details')){
   if(initialized.has(detail))continue;
   const panel=detail.querySelector(':scope > div');if(!panel)continue;
   initialized.add(detail);let previous=detail.open;
   const clear=()=>{delete panel.dataset.creatorDisclosureMotionActive;};
   const observeOpen=()=>{
    const current=detail.open,changed=current!==previous;previous=current;
    if(!current||changed)clear();
    // Initial parser/open events have the same baseline; no load animation.
    if(current&&changed&&detail.isConnected&&root.contains(detail)&&!authorReducedMotion(root)&&!view.matchMedia('(prefers-reduced-motion: reduce)').matches&&!panel.contains(root.ownerDocument.activeElement))panel.dataset.creatorDisclosureMotionActive=motion;
   };
   // Observe the actual native attribute before the next paint when possible;
   // the native toggle event is the compatibility fallback.
   if(typeof view.MutationObserver==='function'){const observer=new view.MutationObserver(observeOpen);observer.observe(detail,{attributes:true,attributeFilter:['open']});}
   else detail.addEventListener('toggle',observeOpen);
   panel.addEventListener('focusin',clear);
   for(const event of ['animationend','animationcancel'])panel.addEventListener(event,e=>{if(e.target===panel&&motionNames.has(e.animationName))clear();});
  }
 }
}
