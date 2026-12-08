import test from 'node:test';
import assert from 'node:assert/strict';
import {measureStructureOverflow} from '../core/structure-diagnostics.js';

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
