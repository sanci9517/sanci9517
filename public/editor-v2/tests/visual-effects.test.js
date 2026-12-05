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

import {ADVANCED_VISUAL_PROPERTY_IDS,ADVANCED_VISUAL_STYLE_KEYS,isAllowlistedAdvancedVisualStyle,listProperties} from '../core/property-registry.js';
import {applyNodeStyle,resolveNodeStyle,STYLE_MAP} from '../core/canvas-engine.js';
import {applyStyleSnapshot,STYLE_SNAPSHOT_PROPERTIES} from '../core/style-snapshot.js';

const brandEffects={
 transformOrigin:'0% 0%',translate:'0px -8px',backdropFilter:'blur(12px) saturate(1.4)',mixBlendMode:'multiply',
 backgroundBlendMode:'soft-light',isolation:'isolate',textDecorationThickness:'3px',textUnderlineOffset:'6px'
};
test('new native visual effects expose finite localized responsive controls and reject arbitrary CSS',()=>{
 assert.deepEqual(ADVANCED_VISUAL_STYLE_KEYS,Object.keys(brandEffects));
 assert.equal(ADVANCED_VISUAL_PROPERTY_IDS.length,8);
 assert.equal(listProperties({nodeType:'root'}).filter(p=>ADVANCED_VISUAL_STYLE_KEYS.includes(p.key)).length,0);
 for(const id of ADVANCED_VISUAL_PROPERTY_IDS){
   const p=getProperty(id);
   assert.equal(p.type,'select');assert.equal(p.command,'responsive.set');assert.equal(p.responsive,true);
   assert.equal(STYLE_MAP[p.key],p.key);
   assert.ok(p.options.includes(p.defaultValue));
   for(const option of p.options){
     assert.equal(normalizeInspectorValue(p,option),option);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,option,'text'),true);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,option,'root'),false);
   }
   for(const value of ['url(/private)','none; color: red','calc(20px * 20)','var(--custom)',{},123]){
     assert.throws(()=>normalizeInspectorValue(p,value),undefined,p.key);
     assert.equal(isAllowlistedAdvancedVisualStyle(p.key,value,'text'),false);
   }
 }
 for(const ratio of ['21 / 9','9 / 16','3 / 2','2 / 3','4 / 5'])assert.equal(normalizeInspectorValue(getProperty('size.aspectRatio'),ratio),ratio);
 for(const preset of ['brightness(.75)','saturate(.6)','saturate(1.5)','hue-rotate(25deg)','hue-rotate(180deg)','contrast(1.2) saturate(1.3)'])assert.equal(normalizeInspectorValue(getProperty('filter.effect'),preset),preset);
});
test('advanced brand design styles share rendering, inheritance, reset and atomic history',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,authored:true}});
 const id=state.selection.primaryId,node=()=>activePage(state).nodes[id];
 const update=(device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId:id,device,patch}});
 update('desktop',brandEffects);
 update('tablet',{backdropFilter:'blur(4px)',textUnderlineOffset:'4px'});
 update('mobile',{translate:'16px 0px',isolation:'auto'});
 const subset=values=>Object.fromEntries(ADVANCED_VISUAL_STYLE_KEYS.map(key=>[key,values[key]]));
 assert.deepEqual(subset(resolveNodeStyle(node(),'desktop')),brandEffects);
 const tablet={...brandEffects,backdropFilter:'blur(4px)',textUnderlineOffset:'4px'};
 const mobile={...tablet,translate:'16px 0px',isolation:'auto'};
 const canvas={style:{}};applyNodeStyle(canvas,node(),'mobile');
 assert.deepEqual(subset(canvas.style),mobile);
 assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),mobile);
 assert.equal(validateInspectorStyleContract(node()),true);
 execute(state,{type:'history.undo'});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),tablet);
 execute(state,{type:'history.redo'});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),mobile);
 update('mobile',{translate:undefined,isolation:null});assert.deepEqual(subset(resolveNodeStyle(node(),'mobile')),tablet);
 assert.equal(validateInspectorStyleContract(node()),true);
 assert.equal(node().metadata.inspectorStyleContract.fields.includes('mobile:translate'),false);
 const before=structuredClone(state.document);
 assert.throws(()=>update('mobile',{translate:'none',backdropFilter:'url(/private)'}));
 assert.deepEqual(state.document,before,'an invalid field rejects the complete style write');
 const legacy=structuredClone(node());
 legacy.responsive.mobile={backdropFilter:'url(/private)',textUnderlineOffset:'-9999px'};
 assert.deepEqual(subset(resolveNodeStyle(legacy,'mobile')),tablet,'invalid imported overrides cannot mask valid wider breakpoints');
 legacy.responsive.mobile=Object.create({translate:'16px 0px'});
 assert.equal(resolveNodeStyle(legacy,'mobile').translate,brandEffects.translate,'inherited prototype values cannot become authored styles');
 const rootStyle=resolveNodeStyle({type:'root',style:brandEffects});
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(rootStyle[key],undefined);
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(resolveNodeStyle({type:'text',style:{[key]:'url(/private)'}})[key],undefined);
});
test('appearance snapshots retain safe advanced effects, reset stale contract markers and preserve visual geometry',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 const add=()=>{execute(state,{type:'element.add',payload:{type:'text',parentId:root,authored:true}});return state.selection.primaryId;};
 const source=add(),target=add();
 const update=(nodeId,device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId,device,patch}});
 const targetNode=()=>activePage(state).nodes[target];
 update(source,'desktop',{...brandEffects,filter:'saturate(1.5)'});update(source,'tablet',{textDecorationThickness:'4px'});
 update(target,'desktop',{translate:'-8px 0px',transformOrigin:'50% 50%',backdropFilter:'blur(4px)',width:'320px'});
 update(target,'mobile',{mixBlendMode:'overlay'});
 const snapshot=captureStyleSnapshot(activePage(state).nodes[source]);
 for(const [key,value] of Object.entries(brandEffects))assert.equal(snapshot.responsive.desktop[key],STYLE_SNAPSHOT_PROPERTIES.includes(key)?value:undefined);
 assert.equal(snapshot.responsive.desktop.filter,'saturate(1.5)');
 const before=structuredClone(targetNode());
 execute(state,{type:'style.snapshot.apply',payload:{nodeId:target,snapshot}});
 const copied=targetNode();
 assert.equal(copied.responsive.desktop.width,'320px');
 assert.equal(copied.responsive.desktop.translate,'-8px 0px');assert.equal(copied.responsive.desktop.transformOrigin,'50% 50%');
 assert.equal(copied.responsive.desktop.backdropFilter,brandEffects.backdropFilter);
 assert.equal(copied.responsive.desktop.filter,'saturate(1.5)');
 assert.equal(copied.responsive.mobile.mixBlendMode,undefined);
 assert.equal(copied.metadata.inspectorStyleContract.fields.includes('mobile:mixBlendMode'),false);
 assert.equal(copied.metadata.inspectorStyleContract.fields.includes('tablet:textDecorationThickness'),true);
 assert.equal(validateInspectorStyleContract(copied),true);
 execute(state,{type:'history.undo'});assert.deepEqual(targetNode(),before);
 execute(state,{type:'history.redo'});assert.deepEqual(targetNode(),copied);
 const invalid={type:'text',id:'legacy',style:{backdropFilter:'url(/private)',filter:'url(/private)',mixBlendMode:'bogus'}};
 assert.deepEqual(captureStyleSnapshot(invalid).style,{});
 assert.deepEqual(applyStyleSnapshot({type:'text',style:{}},{...snapshot,style:invalid.style}).style,{});
 const rootSnapshot=applyStyleSnapshot({type:'root',style:{}},snapshot);
 for(const key of ADVANCED_VISUAL_STYLE_KEYS)assert.equal(rootSnapshot.responsive.desktop[key],undefined);
});

test('all registered visual and layout style fields can be tracked across the four authored scopes',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});
 const id=state.selection.primaryId,properties=listProperties({nodeType:'section'}).filter(p=>p.responsive);
 const patch=Object.fromEntries(properties.map(p=>{
   let value;
   for(const candidate of [p.defaultValue,...p.options||[],'#123456','none','0','1','1px','1deg','normal','1rem','Georgia']){
     try{if(candidate!==undefined){value=normalizeInspectorValue(p,candidate);if(value!==undefined&&value!==null&&value!=='')break;}}catch{}
   }
   assert.ok(value,p.id);return [p.key,value];
 }));
 execute(state,{type:'style.set',payload:{nodeId:id,patch}});
 for(const device of ['desktop','tablet','mobile'])execute(state,{type:'responsive.set',payload:{nodeId:id,device,patch}});
 const node=activePage(state).nodes[id];
 assert.equal(node.metadata.inspectorStyleContract.fields.length,properties.length*4);
 assert.ok(node.metadata.inspectorStyleContract.fields.length>280,'new fields exceed the previous fixed marker cap');
 assert.equal(validateInspectorStyleContract(node),true);
 const duplicate=structuredClone(node);duplicate.metadata.inspectorStyleContract.fields.push(duplicate.metadata.inspectorStyleContract.fields[0]);
 assert.equal(validateInspectorStyleContract(duplicate),false);
});
