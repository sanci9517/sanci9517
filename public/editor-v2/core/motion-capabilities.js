import {NODE_TYPES} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&yts=L&accordion-children=v1';
import {MOTION_STYLE_OPTIONS,isTextRevealName,isTextRevealNodeType,isSvgVectorName,isSvgVectorNodeType} from './motion-style.js?v=20261205-motion-components-v1&schedule=day-layout-v1&yts=L';
import {MOTION_KEYFRAME_TRIGGERS,MOTION_KEYFRAME_TRACKS,isClickMotionNode,isHoverMotionNode,isHorizontalMotionNode,isStickyMotionNode,isDepthMotionNode,isOriginMotionNode,isDecorationMotionNode} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';

const reducedMotion=Object.freeze({mode:'static',fallback:'retain-semantic-content'});
const capabilities=Object.freeze(Object.fromEntries(Object.values(NODE_TYPES).map(type=>{
  const node=type==='spacer'?{type,metadata:{spacerVersion:1},children:[]}:{type};
  const entryNames=MOTION_STYLE_OPTIONS.animationName.filter(name=>
    (!isTextRevealName(name)||isTextRevealNodeType(type))&&
    (!isSvgVectorName(name)||isSvgVectorNodeType(type))
  );
  const timelineTriggers=MOTION_KEYFRAME_TRIGGERS.filter(trigger=>{
    if(trigger==='on-click')return isClickMotionNode(node);
    if(trigger==='on-hover')return isHoverMotionNode(node);
    if(trigger==='horizontal-progress')return isHorizontalMotionNode(node);
    if(trigger==='sticky-release')return isStickyMotionNode(node);
    return true;
  });
  const decorationKinds=Object.freeze(['blur','glow','color','gradient'].filter(kind=>isDecorationMotionNode(node,kind)));
  const timelineTracks=Object.freeze([
    ...MOTION_KEYFRAME_TRACKS.map(track=>track.key),
    ...(isDepthMotionNode(node)?['tilt']:[]),
    ...(decorationKinds.length?['strength']:[])
  ]);
  return [type,Object.freeze({
    status:'PARTIAL',
    entryNames:Object.freeze(entryNames),
    timelineTriggers:Object.freeze(timelineTriggers),
    timelineTracks,
    extensions:Object.freeze({
      origin:isOriginMotionNode(node),
      depth:isDepthMotionNode(node),
      decorationKinds
    }),
    reducedMotion,
    unsupportedFallback:'retain-semantic-content'
  })];
})));
export const MOTION_CAPABILITY_TYPES=Object.freeze(Object.keys(capabilities));

const unavailable=Object.freeze({status:'UNAVAILABLE',entryNames:Object.freeze([]),timelineTriggers:Object.freeze([]),timelineTracks:Object.freeze([]),extensions:Object.freeze({origin:false,depth:false,decorationKinds:Object.freeze([])}),reducedMotion,unsupportedFallback:'retain-semantic-content'});

/** One reviewed motion capability contract shared by Inspector and audit code.
 * PARTIAL describes source coverage only; it is deliberately not acceptance. */
export function getMotionCapability(type){
  return typeof type==='string'&&Object.hasOwn(capabilities,type)?capabilities[type]:unavailable;
}

export function isMotionEntryAllowed(type,name){
  return getMotionCapability(type).entryNames.includes(name);
}

export function isKnownMotionEntryName(name){
  return typeof name==='string'&&MOTION_STYLE_OPTIONS.animationName.includes(name);
}

export function isMotionTriggerAllowed(type,trigger){
  return getMotionCapability(type).timelineTriggers.includes(trigger);
}

export function isMotionTrackAllowed(typeOrNode,track,decorationKind){
  const node=typeOrNode&&typeof typeOrNode==='object'?typeOrNode:null;
  const capability=getMotionCapability(node?.type??typeOrNode);
  if(!capability.timelineTracks.includes(track))return false;
  if(track!=='strength')return true;
  if(node)return isDecorationMotionNode(node,decorationKind);
  return decorationKind===undefined?capability.extensions.decorationKinds.length>0:capability.extensions.decorationKinds.includes(decorationKind);
}
