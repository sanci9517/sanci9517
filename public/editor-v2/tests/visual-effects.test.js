import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInspectorGradient,formatInspectorGradient} from '../core/background-gradient.js';
import {parseInspectorShadows,formatInspectorShadows,normalizeInspectorValue,getInspectorValueContract} from '../core/property-values.js';
import {getProperty} from '../core/property-registry.js';
import {backgroundImageValue,legacyBackgroundGradient} from '../core/background-asset.js';
import {createDocument} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {captureStyleSnapshot} from '../core/style-snapshot.js';
import {validateInspectorStyleContract} from '../core/inspector-style-contract.js';
import {normalizeStatePatch,buildStateStyles} from '../core/state-styles.js';

const gradient='linear-gradient(90.5deg, #12345678 0%, #abc 37.5%, #fedcba 100%)';
const stack='0 4px 12px 0 #0005, inset 0 1px 3px 0 #abc8, -8px 0 0 -2px #123456';
test('typed gradients retain preset and custom stops and never permit resource or CSS injection',()=>{
 const prop=getProperty('background.gradient');
 assert.equal(getInspectorValueContract(prop).maxStops,4);
 assert.equal(normalizeInspectorValue(prop,gradient),gradient);
 assert.equal(formatInspectorGradient(parseInspectorGradient(gradient)),gradient);
 for(const preset of prop.options)assert.equal(normalizeInspectorValue(prop,preset),preset);
 for(const bad of [
   'linear-gradient(361deg, #000 0%, #fff 100%)','linear-gradient(90deg, #000 80%, #fff 10%)',
   'linear-gradient(90deg, #000 0%, #fff 101%)','linear-gradient(90deg, red 0%, #fff 100%)',
   'linear-gradient(90deg, #000 0%, #111 25%, #222 50%, #333 75%, #444 100%)',
   'linear-gradient(90deg, #000 0%, url(/secret) 100%)','linear-gradient(90deg, #000 0%, #fff 100%);color:red',
   'linear-gradient(90deg, #000 0%, var(--evil) 100%)','linear-gradient(NaNdeg, #000 0%, #fff 100%)',
   'linear-gradient(1e2deg, #000 0%, #fff 100%)'
 ]){
  assert.equal(parseInspectorGradient(bad),null,bad);
  assert.throws(()=>normalizeInspectorValue(prop,bad),undefined,bad);
  assert.equal(backgroundImageValue({backgroundImage:bad}),'none');
 }
 assert.equal(backgroundImageValue({backgroundImage:gradient}),gradient);
 assert.equal(backgroundImageValue({backgroundImage:'none',background:gradient}),'none');
 assert.equal(legacyBackgroundGradient(gradient),'','legacy shorthand promotion stays allowlisted');
 assert.throws(()=>formatInspectorGradient({angle:'',stops:parseInspectorGradient(gradient).stops}));
});
test('bounded shadow stack parsing, ordering and strict input',()=>{
 const prop=getProperty('shadow.box');
 const layers=parseInspectorShadows(stack);
 assert.equal(layers.length,3);assert.equal(layers[1].inset,true);assert.equal(layers[2].x,-8);
 assert.equal(formatInspectorShadows(layers),stack);assert.equal(normalizeInspectorValue(prop,stack),stack);
 assert.equal(formatInspectorShadows(layers.toReversed()),stack.split(', ').toReversed().join(', '));
 assert.deepEqual(parseInspectorShadows('none'),[]);assert.equal(formatInspectorShadows([]),'none');
 for(const bad of [stack+', 0 0 0 #000, 0 0 0 #fff','none, 0 0 0 #fff','0 0 2px #000,','0 0 2px #000, url(/private)','0 0 2px #000; color:red','0 0 -2px #000','0 0 2px #000, 513px 0 2px #000']){
  assert.equal(parseInspectorShadows(bad),null,bad);assert.throws(()=>normalizeInspectorValue(prop,bad));
 }
});
test('gradient and shadow stacks use responsive command/history/style snapshots and safe state CSS',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root}});
 const id=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'tablet',patch:{backgroundImage:gradient,boxShadow:stack}}});
 let node=activePage(state).nodes[id];
 assert.equal(validateInspectorStyleContract(node),true);
 assert.equal(captureStyleSnapshot(node).responsive.tablet.backgroundImage,gradient);
 assert.equal(captureStyleSnapshot(node).responsive.tablet.boxShadow,stack);
 node={...node,metadata:{...node.metadata,stateVersion:1},states:normalizeStatePatch(node,'hover','tablet',{backgroundImage:gradient,boxShadow:stack})};
 const css=buildStateStyles({nodes:{[id]:node}},'tablet');
 assert.ok(css.includes('background-image:'+gradient+'!important;'));assert.ok(css.includes('box-shadow:'+stack+'!important;'));
 execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[id].responsive.tablet.backgroundImage,undefined);
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[id].responsive.tablet.backgroundImage,gradient);
 assert.equal(activePage(state).nodes[id].responsive.tablet.boxShadow,stack);
});
