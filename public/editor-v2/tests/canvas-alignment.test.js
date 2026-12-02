import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANVAS_ALIGNMENT_DEFAULTS,
  canvasAlignmentPreferencesKey,
  findCanvasAlignment,
  hasValidCanvasParent,
  normalizeCanvasAlignmentPreferences,
  readCanvasAlignmentPreferences,
  resolveCanvasDragPosition,
  resolveCanvasResizeSize,
  snapCanvasValueToGrid,
  writeCanvasAlignmentPreferences
} from '../core/canvas-alignment.js';

test('canvas alignment preferences are safe, owner-scoped, bounded, and resettable',()=>{
  assert.deepEqual(normalizeCanvasAlignmentPreferences(null),CANVAS_ALIGNMENT_DEFAULTS);
  assert.equal(canvasAlignmentPreferencesKey('user/one').endsWith('user:anonymous'),true,'malformed owner IDs never share another owner’s key');
  assert.notEqual(canvasAlignmentPreferencesKey('user-a'),canvasAlignmentPreferencesKey('user-b'));
  assert.deepEqual(normalizeCanvasAlignmentPreferences({gridVisible:1,snapEnabled:false,guidesVisible:false,gridSpacing:1000}),{
    version:1,gridVisible:false,snapEnabled:false,guidesVisible:false,gridSpacing:64
  });
  const values=new Map();
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const saved=writeCanvasAlignmentPreferences('owner-1',{gridVisible:true,snapEnabled:false,guidesVisible:false,gridSpacing:16},storage);
  assert.equal(saved.saved,true);
  assert.deepEqual(readCanvasAlignmentPreferences('owner-1',storage),saved.preferences);
  assert.deepEqual(readCanvasAlignmentPreferences('owner-2',storage),CANVAS_ALIGNMENT_DEFAULTS,'another user cannot inherit saved alignment preferences');
  const reset=writeCanvasAlignmentPreferences('owner-1',CANVAS_ALIGNMENT_DEFAULTS,storage);
  assert.equal(reset.saved,true);
  assert.deepEqual(readCanvasAlignmentPreferences('owner-1',storage),CANVAS_ALIGNMENT_DEFAULTS);
  assert.deepEqual(readCanvasAlignmentPreferences('owner-1',{getItem(){throw new Error('storage blocked')}}),CANVAS_ALIGNMENT_DEFAULTS);
});

test('alignment chooses nearest valid sibling edge or center and returns stable guide priority',()=>{
  const result=findCanvasAlignment({left:102,top:203,right:202,bottom:303},[
    {nodeId:'far',rect:{left:110,top:210,right:210,bottom:310}},
    {nodeId:'near',rect:{left:100,top:200,right:200,bottom:300}}
  ],{zoom:1,threshold:6});
  assert.equal(result.x.delta,-2);
  assert.equal(result.x.nodeId,'near');
  assert.equal(result.x.targetFeature,'center','equal-distance ties prefer center alignment over outer edges');
  assert.equal(result.y.delta,-3);
  assert.equal(result.skipped,false);
});

test('screen threshold scales with zoom so the CSS-pixel snap distance is stable',()=>{
  const cssGap=5;
  for(const zoom of [.5,1,1.5]){
    const target={left:100*zoom,top:100*zoom,right:200*zoom,bottom:150*zoom};
    const candidate={nodeId:'sibling',rect:{left:(100+cssGap)*zoom,top:100*zoom,right:(200+cssGap)*zoom,bottom:150*zoom}};
    const result=findCanvasAlignment(target,[candidate],{zoom,threshold:6});
    assert.equal(result.x.delta,cssGap);
  }
  const outside=findCanvasAlignment({left:0,top:0,right:10,bottom:10},[{rect:{left:20,top:0,right:30,bottom:10}}],{zoom:1,threshold:6});
  assert.equal(outside.x,null,'a guide beyond the explicit 6 CSS-pixel threshold does not attract the node');
});

test('guide snap takes priority over grid; disabled snapping keeps a visual guide without moving geometry',()=>{
  const input={x:17,y:22,targetRect:{left:17,top:22,right:117,bottom:122},candidates:[
    {nodeId:'guide',rect:{left:20,top:20,right:120,bottom:120}}
  ],zoom:1,preferences:{gridVisible:false,snapEnabled:true,guidesVisible:true,gridSpacing:8}};
  const snapped=resolveCanvasDragPosition(input);
  assert.equal(snapped.x,20,'the 3px guide delta beats the 16px grid position');
  assert.equal(snapped.y,20);
  assert.equal(snapped.snapSource.x,'guide');
  const free=resolveCanvasDragPosition({...input,preferences:{...input.preferences,snapEnabled:false}});
  assert.deepEqual({x:free.x,y:free.y},{x:17,y:22});
  assert.ok(free.guides.x&&free.guides.y,'guides can remain visible while snapping is turned off');
  const hidden=resolveCanvasDragPosition({...input,preferences:{...input.preferences,guidesVisible:false}});
  assert.equal(hidden.guides.x,null);
  assert.equal(hidden.x,20,'hiding guides does not change snapping behavior');
});

test('invalid guide rectangles and oversized candidate lists are ignored without blocking grid snap',()=>{
  const bad=findCanvasAlignment({left:0,top:0,right:10,bottom:10},[
    {nodeId:'invalid',rect:{left:NaN,top:0,right:10,bottom:10}}
  ]);
  assert.deepEqual({x:bad.x,y:bad.y,skipped:bad.skipped},{x:null,y:null,skipped:false});
  const candidates=Array.from({length:201},(_,i)=>({nodeId:String(i),rect:{left:1,top:1,right:11,bottom:11}}));
  const bounded=findCanvasAlignment({left:0,top:0,right:10,bottom:10},candidates,{maxCandidates:2});
  assert.deepEqual({x:bounded.x,y:bounded.y,matches:bounded.matches,skipped:bounded.skipped},{x:null,y:null,matches:{x:[],y:[]},skipped:true});
  const resolved=resolveCanvasDragPosition({x:7,y:9,targetRect:{left:0,top:0,right:10,bottom:10},candidates,preferences:{snapEnabled:true,gridSpacing:8}});
  assert.deepEqual({x:resolved.x,y:resolved.y,sources:resolved.snapSource},{x:8,y:8,sources:{x:'grid',y:'grid'}});
});

test('resize snapping aligns the active edge or center and keeps the existing minimum',()=>{
  const aligned=resolveCanvasResizeSize({
    width:196,height:96,targetRect:{left:10,top:20,right:206,bottom:116},
    candidates:[{nodeId:'sibling',rect:{left:210,top:20,right:310,bottom:120}}],zoom:1,
    preferences:{snapEnabled:true,gridSpacing:8}
  });
  assert.equal(aligned.width,200,'the right edge attracts the resizing edge by 4 CSS pixels');
  assert.equal(aligned.height,100,'the bottom edge attracts the resizing edge by 4 CSS pixels');
  assert.equal(aligned.snapSource.x,'guide');
  assert.equal(snapCanvasValueToGrid(26,8),24);
  const minimum=resolveCanvasResizeSize({width:24,height:24,targetRect:{left:0,top:0,right:24,bottom:24},candidates:[],preferences:{snapEnabled:true,gridSpacing:8}});
  assert.deepEqual({width:minimum.width,height:minimum.height},{width:24,height:24});
});

test('canvas movement rejects orphaned, cyclic, or stale hierarchy references',()=>{
  const root={id:'root',children:['parent']},parent={id:'parent',parentId:'root',children:['child']},child={id:'child',parentId:'parent'};
  const valid={rootId:'root',nodes:{root,parent,child}};
  assert.equal(hasValidCanvasParent(valid,child),true);
  assert.equal(hasValidCanvasParent(valid,root),false,'the Page Model root is never a draggable content node');
  const orphan={...child,parentId:'missing'};
  assert.equal(hasValidCanvasParent({...valid,nodes:{...valid.nodes,child:orphan}},orphan),false);
  assert.equal(hasValidCanvasParent({...valid,nodes:{...valid.nodes,parent:{...parent,children:[]}}},child),false);
  const cyclic={id:'parent',parentId:'child',children:['child']};
  assert.equal(hasValidCanvasParent({...valid,nodes:{root,parent:cyclic,child:{...child,parentId:'parent'}}},child),false);
});
