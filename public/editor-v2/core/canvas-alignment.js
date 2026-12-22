import {constrainCanvasResize} from './canvas-resize-geometry.js?v=20261222-res013-font-registry-v1';

export const CANVAS_ALIGNMENT_DEFAULTS=Object.freeze({
  version:1,
  gridVisible:false,
  snapEnabled:true,
  guidesVisible:true,
  gridSpacing:8
});

export const MAX_ALIGNMENT_CANDIDATES=200;
const OWNER_ID=/^[A-Za-z0-9_-]{1,96}$/u;
export const CANVAS_ALIGNMENT_PREFERENCE_KEY='sanci-editor-canvas-alignment-v1';

export function canvasAlignmentPreferencesKey(userId){
  return `${CANVAS_ALIGNMENT_PREFERENCE_KEY}:user:${typeof userId==='string'&&OWNER_ID.test(userId)?encodeURIComponent(userId):'anonymous'}`;
}

/** Strict authoring input: do not silently clamp or round an invalid value. */
export function parseCanvasGridSpacing(value){
  const text=typeof value==='number'?String(value):typeof value==='string'?value:null;
  if(!text||!/^\d{1,2}$/u.test(text))return null;
  const spacing=Number(text);
  return spacing>=4&&spacing<=64?spacing:null;
}

export function normalizeCanvasAlignmentPreferences(value){
  const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const spacing=Number(source.gridSpacing);
  return {
    version:1,
    gridVisible:source.gridVisible===true,
    snapEnabled:source.snapEnabled!==false,
    guidesVisible:source.guidesVisible!==false,
    gridSpacing:Number.isFinite(spacing)?Math.max(4,Math.min(64,Math.round(spacing))):CANVAS_ALIGNMENT_DEFAULTS.gridSpacing
  };
}

export function readCanvasAlignmentPreferences(userId,storage){
  let source=storage;
  try{if(source===undefined)source=globalThis.localStorage}catch{return {...CANVAS_ALIGNMENT_DEFAULTS}}
  if(!source)return {...CANVAS_ALIGNMENT_DEFAULTS};
  try{
    const raw=source.getItem(canvasAlignmentPreferencesKey(userId));
    if(!raw)return {...CANVAS_ALIGNMENT_DEFAULTS};
    const record=JSON.parse(raw);
    if(!record||typeof record!=='object'||Array.isArray(record)||record.version!==1||record.userId!==(typeof userId==='string'&&OWNER_ID.test(userId)?userId:null))return {...CANVAS_ALIGNMENT_DEFAULTS};
    return normalizeCanvasAlignmentPreferences(record);
  }catch{return {...CANVAS_ALIGNMENT_DEFAULTS}}
}

export function writeCanvasAlignmentPreferences(userId,value,storage){
  const preferences=normalizeCanvasAlignmentPreferences(value);
  let source=storage;
  try{if(source===undefined)source=globalThis.localStorage}catch{return {saved:false,preferences}}
  if(!source)return {saved:false,preferences};
  const ownerId=typeof userId==='string'&&OWNER_ID.test(userId)?userId:null;
  const serialized=JSON.stringify({...preferences,userId:ownerId});
  try{
    const key=canvasAlignmentPreferencesKey(ownerId);
    source.setItem(key,serialized);
    return {saved:source.getItem(key)===serialized,preferences};
  }catch{return {saved:false,preferences}}
}

function finiteRect(rect){
  if(!rect||![rect.left,rect.top,rect.right,rect.bottom].every(Number.isFinite))return false;
  return rect.right>=rect.left&&rect.bottom>=rect.top;
}

function axisMatches(targetStart,targetEnd,referenceStart,referenceEnd,zoom,threshold){
  const center=(start,end)=>(start+end)/2;
  const targetPoints=[
    {name:'start',value:targetStart,priority:1},
    {name:'center',value:center(targetStart,targetEnd),priority:0},
    {name:'end',value:targetEnd,priority:1}
  ];
  const referencePoints=[
    {name:'start',value:referenceStart,priority:1},
    {name:'center',value:center(referenceStart,referenceEnd),priority:0},
    {name:'end',value:referenceEnd,priority:1}
  ];
  const matches=[];
  for(const targetPoint of targetPoints)for(const referencePoint of referencePoints){
    const delta=(referencePoint.value-targetPoint.value)/zoom;
    if(Math.abs(delta)<=threshold)matches.push({delta,coordinate:referencePoint.value,targetFeature:targetPoint.name,referenceFeature:referencePoint.name,priority:targetPoint.priority+referencePoint.priority});
  }
  matches.sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.priority-b.priority||a.targetFeature.localeCompare(b.targetFeature)||a.referenceFeature.localeCompare(b.referenceFeature));
  return matches;
}

/**
 * Resolve alignment candidates in CSS-pixel units. DOMRect input is in screen
 * pixels, so multiplying the threshold by zoom keeps the interaction stable
 * at every preview scale. Above the candidate budget we skip guides (grid
 * snapping remains available) to keep pointer movement bounded.
 */
export function findCanvasAlignment(targetRect,candidateRects,{zoom=1,threshold=6,maxCandidates=MAX_ALIGNMENT_CANDIDATES}={}){
  const scale=Number.isFinite(zoom)&&zoom>0?zoom:1;
  const safeThreshold=Number.isFinite(threshold)?Math.max(0,threshold):6;
  const candidates=Array.isArray(candidateRects)?candidateRects:[];
  if(!finiteRect(targetRect)||candidates.length>maxCandidates)return {x:null,y:null,matches:{x:[],y:[]},skipped:candidates.length>maxCandidates};
  const result={x:null,y:null,matches:{x:[],y:[]},skipped:false};
  for(const candidate of candidates){
    if(!finiteRect(candidate.rect))continue;
    const x=axisMatches(targetRect.left,targetRect.right,candidate.rect.left,candidate.rect.right,scale,safeThreshold);
    const y=axisMatches(targetRect.top,targetRect.bottom,candidate.rect.top,candidate.rect.bottom,scale,safeThreshold);
    for(const match of x)result.matches.x.push({...match,nodeId:candidate.nodeId??null});
    for(const match of y)result.matches.y.push({...match,nodeId:candidate.nodeId??null});
  }
  for(const axis of ['x','y']){
    result.matches[axis].sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.priority-b.priority||a.targetFeature.localeCompare(b.targetFeature)||a.referenceFeature.localeCompare(b.referenceFeature));
    result[axis]=result.matches[axis][0]||null;
  }
  return result;
}

export function hasValidCanvasParent(page,node){
  if(!page||!node||node.id===page.rootId)return false;
  const nodes=page.nodes??{},seen=new Set();
  let cursor=node;
  while(cursor&&cursor.id!==page.rootId){
    if(seen.has(cursor.id)||typeof cursor.parentId!=='string')return false;
    seen.add(cursor.id);
    const parent=nodes[cursor.parentId];
    if(!parent||!Array.isArray(parent.children)||!parent.children.includes(cursor.id))return false;
    cursor=parent;
  }
  return cursor?.id===page.rootId;
}

export function snapCanvasValueToGrid(value,spacing=CANVAS_ALIGNMENT_DEFAULTS.gridSpacing){
  const step=Number.isFinite(spacing)?Math.max(1,spacing):CANVAS_ALIGNMENT_DEFAULTS.gridSpacing;
  return Math.round(value/step)*step;
}

export function resolveCanvasDragPosition({x,y,targetRect,candidates,zoom=1,preferences=CANVAS_ALIGNMENT_DEFAULTS}){
  const settings=normalizeCanvasAlignmentPreferences(preferences);
  const alignment=findCanvasAlignment(targetRect,candidates,{zoom});
  const guideX=settings.guidesVisible?alignment.x:null;
  const guideY=settings.guidesVisible?alignment.y:null;
  if(!settings.snapEnabled)return {x,y,guides:{x:guideX,y:guideY},snapSource:{x:null,y:null}};
  const snappedX=alignment.x?x+alignment.x.delta:snapCanvasValueToGrid(x,settings.gridSpacing);
  const snappedY=alignment.y?y+alignment.y.delta:snapCanvasValueToGrid(y,settings.gridSpacing);
  return {
    x:snappedX,
    y:snappedY,
    guides:{x:guideX,y:guideY},
    snapSource:{x:alignment.x?'guide':'grid',y:alignment.y?'guide':'grid'}
  };
}

export function resolveCanvasResizeSize({width,height,targetRect,candidates,zoom=1,preferences=CANVAS_ALIGNMENT_DEFAULTS,minSize=24,constraints,ratio=null,axis='width'}){
  const settings=normalizeCanvasAlignmentPreferences(preferences);
  const alignment=findCanvasAlignment(targetRect,candidates,{zoom});
  const xMatch=alignment.matches.x.find(match=>match.targetFeature==='end'||match.targetFeature==='center')||null;
  const yMatch=alignment.matches.y.find(match=>match.targetFeature==='end'||match.targetFeature==='center')||null;
  const initial=constrainCanvasResize({width,height,constraints,minSize,ratio,axis});
  const proportional=initial.ratioPreserved;
  const useX=!proportional||axis==='width',useY=!proportional||axis==='height';
  const apply=(size,match,enabled)=>{
    if(!settings.snapEnabled||!enabled)return size;
    if(match)return Math.round(size+match.delta*(match.targetFeature==='center'?2:1));
    return snapCanvasValueToGrid(size,settings.gridSpacing);
  };
  const wantedWidth=apply(initial.width,xMatch,useX),wantedHeight=apply(initial.height,yMatch,useY);
  const final=constrainCanvasResize({width:wantedWidth,height:wantedHeight,constraints,minSize,ratio,axis});
  // If a bound prevents snapping, never report a guide/grid match that the
  // element could not reach. A ratio-locked gesture snaps on one axis only.
  const alignedX=useX&&(!settings.snapEnabled||Math.abs(final.width-wantedWidth)<.01);
  const alignedY=useY&&(!settings.snapEnabled||Math.abs(final.height-wantedHeight)<.01);
  return {width:final.width,height:final.height,
    guides:{x:settings.guidesVisible&&alignedX?xMatch:null,y:settings.guidesVisible&&alignedY?yMatch:null},
    snapSource:{x:settings.snapEnabled&&alignedX?(xMatch?'guide':'grid'):null,y:settings.snapEnabled&&alignedY?(yMatch?'guide':'grid'):null}};
}
