import {resolveResponsiveValue} from './responsive.js?v=20261203-editor-components-responsive-v2';
import {isAllowlistedMotionStyle} from './motion-style.js?v=20261205-motion-components-v1&yts=L';

// Look only at authored, valid color declarations. Default Canvas root text is
// not an authored override of the Schedule's independent default palette.
export function authoredScheduleForeground(page,node,device){
 const seen=new Set();
 for(let current=node,depth=0;current&&depth<129;depth++){
  if(seen.has(current.id))return false;
  seen.add(current.id);
  const color=resolveResponsiveValue(current.responsive,'color',device).value??current.style?.color,text=typeof color==='string'?color.trim():'';
  if(isAllowlistedMotionStyle('color',color)&&text&&CSS.supports('color',text))return true;
  current=page?.nodes?.[current.parentId];
 }
 return false;
}

// An independently painted list card remains the fallback unless the Schedule
// itself has an explicit supported solid fill.
export function authoredScheduleSurface(node,device){
 const value=resolveResponsiveValue(node?.responsive,'backgroundColor',device).value??node?.style?.backgroundColor;
 return typeof value==='string'&&isAllowlistedMotionStyle('backgroundColor',value)&&CSS.supports('background-color',value.trim());
}
