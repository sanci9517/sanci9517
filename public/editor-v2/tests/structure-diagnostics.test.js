import test from 'node:test';
import assert from 'node:assert/strict';
import {measureStructureOverflow,findStructureGapBands} from '../core/structure-diagnostics.js';

test('measures horizontal and vertical overflow independently with a one pixel tolerance',()=>{
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:102,clientHeight:80,scrollHeight:80}),['x']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:100,clientHeight:80,scrollHeight:83}),['y']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:104,clientHeight:80,scrollHeight:84}),['x','y']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:101,clientHeight:80,scrollHeight:81}),[]);
});

test('accepts a bounded tolerance and ignores invalid elements and dimensions without throwing',()=>{
  const box={clientWidth:100,scrollWidth:110,clientHeight:80,scrollHeight:80};
  assert.deepEqual(measureStructureOverflow(box,10),[]);
  assert.deepEqual(measureStructureOverflow(box,-1),['x']);
  assert.deepEqual(measureStructureOverflow(box,1000),[],'tolerance is capped to prevent disabling useful diagnostics');
  assert.deepEqual(measureStructureOverflow(box,Number.NaN),['x'],'invalid tolerance uses the safe default');
  assert.deepEqual(measureStructureOverflow(null),[]);
  assert.deepEqual(measureStructureOverflow({clientWidth:NaN,scrollWidth:10,clientHeight:0,scrollHeight:2}),[]);
  assert.deepEqual(measureStructureOverflow({get clientWidth(){throw new Error('unreadable')}}),[]);
});

test('describes stacking contexts without treating static z-index as a context', async()=>{
  const {describeStackingContext}=await import('../core/structure-diagnostics.js');
  assert.deepEqual(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',transform:'none'}),{creates:false,summary:'',reasons:[]});
  assert.deepEqual(describeStackingContext({position:'static',zIndex:'8',opacity:'1'}),{creates:false,summary:'',reasons:[]},'static non-flex items ignore z-index');
  assert.match(describeStackingContext({position:'relative',zIndex:'7',opacity:'1'}).summary,/z-index: 7/);
  assert.match(describeStackingContext({position:'static',zIndex:'3',opacity:'1'},{isFlexOrGridItem:true}).summary,/flex\/grid item z-index: 3/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'0.8',transform:'none'}).summary,/opacity: 0\.8/);
  const combined=describeStackingContext({position:'static',zIndex:'auto',opacity:'1',isolation:'isolate',contain:'paint',willChange:'transform, opacity',mixBlendMode:'multiply'});
  assert.equal(combined.creates,true);
  assert.match(combined.summary,/isolation/);
  assert.match(combined.summary,/contain: paint/);
  assert.match(combined.summary,/will-change: transform, opacity/);
  assert.match(combined.summary,/mix-blend-mode/);
  assert.match(describeStackingContext({position:'fixed',zIndex:'auto',opacity:'1'}).summary,/position: fixed/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',containerType:'inline-size'}).summary,/container-type: inline-size/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',clipPath:'inset(0px)'}).summary,/clip-path/);
  assert.equal(describeStackingContext(null).creates,false);
  assert.equal(describeStackingContext({get opacity(){throw new Error('unreadable')}}).creates,false,'unreadable style must not break X-ray rendering');
});

const rect=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height});
test('measured gap bands use physical axes, viewport zoom and matching declared gap',()=>{
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16}),[{axis:'x',left:40,top:0,width:16,height:40}]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(0,52,40,40)],{rowGap:12}),[{axis:'y',left:0,top:40,width:40,height:12}]);
  assert.deepEqual(findStructureGapBands([rect(0,0,20,20),rect(28,0,20,20)],{columnGap:16,scale:.5}),[{axis:'x',left:20,top:0,width:8,height:20}]);
  assert.deepEqual(findStructureGapBands([rect(56,0,40,40),rect(0,0,40,40)],{columnGap:16}),[{axis:'x',left:40,top:0,width:16,height:40}]);
});
test('gap diagnostics ignore unrelated spacing, invalid geometry and bounded excessive input',()=>{
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(70,0,40,40)],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,40,40,40)],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16,limit:0}),[]);
  assert.deepEqual(findStructureGapBands(Array(81).fill(rect(0,0,10,10)),{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([null,rect(0,0,40,40),{left:NaN}],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16,scale:0}),[]);
});
