import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANVAS_ALIGNMENT_DEFAULTS,
  canvasAlignmentPreferencesKey,
  findCanvasAlignment,
  hasValidCanvasParent,
  normalizeCanvasAlignmentPreferences,
  parseCanvasGridSpacing,
  readCanvasAlignmentPreferences,
  resolveCanvasDragPosition,
  resolveCanvasResizeSize,
  snapCanvasValueToGrid,
  writeCanvasAlignmentPreferences
} from '../core/canvas-alignment.js';
import {canvasResizeAxis,canvasResizeBounds,constrainCanvasResize} from '../core/canvas-resize-geometry.js';
import {fitSelectionZoom} from '../core/canvas-fit-selection.js';

test('selection fit uses available canvas space and respects editor zoom limits',()=>{
  assert.equal(fitSelectionZoom({currentZoom:1,selectionWidth:400,selectionHeight:200,viewportWidth:600,viewportHeight:400,padding:40}),1.3);
  assert.equal(fitSelectionZoom({currentZoom:.5,selectionWidth:100,selectionHeight:100,viewportWidth:900,viewportHeight:700}),1.5,'large available space stops at the editor maximum');
  assert.equal(fitSelectionZoom({currentZoom:1.4,selectionWidth:5000,selectionHeight:5000,viewportWidth:320,viewportHeight:240}),.35,'large selections remain within the editor minimum');
});

test('selection fit fails closed for empty, non-finite, or unusable bounds',()=>{
  assert.equal(fitSelectionZoom({currentZoom:1,selectionWidth:0,selectionHeight:20,viewportWidth:500,viewportHeight:400}),null,'an empty selection cannot request a fit');
  assert.equal(fitSelectionZoom({currentZoom:1,selectionWidth:20,selectionHeight:20,viewportWidth:80,viewportHeight:80,padding:48}),null,'padding cannot leave a negative viewport');
  assert.equal(fitSelectionZoom({currentZoom:1,selectionWidth:NaN,selectionHeight:20,viewportWidth:500,viewportHeight:400}),null,'invalid geometry cannot produce a NaN zoom');
});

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


test('canvas resize bounds prioritize author CSS min/max over the gesture floor',()=>{
  assert.deepEqual(canvasResizeBounds({minWidth:80,maxWidth:120,minHeight:60,maxHeight:12}),{width:{min:80,max:120},height:{min:60,max:60}},'CSS min wins conflicting authored max');
  assert.deepEqual(canvasResizeBounds({maxWidth:12,maxHeight:10}),{width:{min:12,max:12},height:{min:10,max:10}},'small authored max is not silently overridden');
  const bounds={minWidth:96,maxWidth:156,minHeight:64,maxHeight:104};
  assert.deepEqual(constrainCanvasResize({width:200,height:1,constraints:bounds}),{width:156,height:64,ratioPreserved:false});
  assert.deepEqual(constrainCanvasResize({width:-8,height:-9}),{width:24,height:24,ratioPreserved:false});
});

test('proportional corner resize intersects both dimensions and supports either driving axis',()=>{
  const constraints={minWidth:96,maxWidth:156,minHeight:64,maxHeight:104};
  assert.equal(canvasResizeAxis({startWidth:120,startHeight:80,width:150,height:81}),'width');
  assert.equal(canvasResizeAxis({startWidth:120,startHeight:80,width:121,height:100}),'height');
  assert.deepEqual(constrainCanvasResize({width:250,height:80,ratio:1.5,axis:'width',constraints}),{width:156,height:104,ratioPreserved:true});
  assert.deepEqual(constrainCanvasResize({width:120,height:50,ratio:1.5,axis:'height',constraints}),{width:96,height:64,ratioPreserved:true});
  assert.deepEqual(constrainCanvasResize({width:100,height:100,ratio:2,axis:'height',constraints:{maxWidth:100,minHeight:100}}),{width:100,height:100,ratioPreserved:false},'incompatible constraints win over a ratio that cannot be preserved');
});

test('proportional snapping uses only the driving axis and bounded guide matches stay truthful',()=>{
  const candidates=[{nodeId:'a',rect:{left:152,top:101,right:200,bottom:151}}];
  const locked=resolveCanvasResizeSize({width:149,height:99.333,targetRect:{left:0,top:0,right:149,bottom:99.333},candidates,ratio:1.5,axis:'width'});
  assert.equal(locked.width,152);assert.ok(Math.abs(locked.width/locked.height-1.5)<.0001);
  assert.equal(locked.snapSource.x,'guide');assert.equal(locked.snapSource.y,null);assert.equal(locked.guides.y,null);
  const bounded=resolveCanvasResizeSize({width:149,height:99,targetRect:{left:0,top:0,right:149,bottom:99},candidates,constraints:{maxWidth:150},ratio:1.5,axis:'width'});
  assert.deepEqual([bounded.width,bounded.height],[150,100]);assert.equal(bounded.guides.x,null);assert.equal(bounded.snapSource.x,null,'a guide beyond author max cannot be reached');
});

test('physical handle axes preserve authored logical size keys and exact preview rollback across writing modes',async()=>{
 const {canvasResizePropertyKeys,captureCanvasResizeStyles,restoreCanvasResizeStyles,canvasResizePatch,applyCanvasResizePreview}=await import('../core/canvas-resize-geometry.js');
 const fake=(writingMode,inlineStyle)=>{const style={...inlineStyle};return {style,offsetWidth:100,offsetHeight:120,ownerDocument:{defaultView:{getComputedStyle:()=>({
   writingMode,boxSizing:'border-box',width:style[writingMode.startsWith('vertical')?(style.blockSize?'blockSize':'width'):(style.inlineSize?'inlineSize':'width')],height:style[writingMode.startsWith('vertical')?(style.inlineSize?'inlineSize':'height'):(style.blockSize?'blockSize':'height')]
 })}}}};
 const horizontal=fake('horizontal-tb',{width:'180px',height:'80px',inlineSize:'150px'});
 assert.deepEqual(canvasResizePropertyKeys(horizontal),{width:'inlineSize',height:'height'});
 const initial=captureCanvasResizeStyles(horizontal);
 assert.deepEqual(applyCanvasResizePreview(horizontal,{width:155,height:90}),{width:155,height:90});
 assert.deepEqual(canvasResizePatch(horizontal,{width:155,height:90}),{inlineSize:'155px',height:'90px'});
 assert.equal(horizontal.style.width,'180px','physical fallback remains untouched');
 restoreCanvasResizeStyles(horizontal,initial);assert.deepEqual(horizontal.style,{width:'180px',height:'80px',inlineSize:'150px'});
 const vertical=fake('vertical-rl',{width:'180px',height:'80px',inlineSize:'150px',blockSize:'120px'});
 assert.deepEqual(canvasResizePropertyKeys(vertical),{width:'blockSize',height:'inlineSize'});
 const saved=captureCanvasResizeStyles(vertical);applyCanvasResizePreview(vertical,{width:140,height:100});
 assert.deepEqual(canvasResizePatch(vertical,{width:140,height:100}),{blockSize:'140px',inlineSize:'100px'});
 restoreCanvasResizeStyles(vertical,saved);assert.equal(vertical.style.blockSize,'120px');assert.equal(vertical.style.inlineSize,'150px');
 const legacy=fake('horizontal-tb',{width:'100px',height:'80px'});
 assert.deepEqual(canvasResizePropertyKeys(legacy),{width:'width',height:'height'});
 assert.deepEqual(canvasResizePatch(legacy,{width:110,height:81}),{width:'110px',height:'81px'});
});


test('grid-spacing authoring validates before applying, including integer bounds and exact native input',()=>{
  for(const [input,expected] of [['4',4],['8',8],['16',16],['64',64],[24,24],['08',8]]){
    assert.equal(parseCanvasGridSpacing(input),expected,JSON.stringify(input));
  }
  for(const invalid of ['',null,undefined,true,{},'3','65','100','4.5','16.0','2e1',' 16 ','-8','+8',Infinity,NaN,7.5]){
    assert.equal(parseCanvasGridSpacing(invalid),null,String(invalid));
  }
});
