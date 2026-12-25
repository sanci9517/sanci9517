import assert from 'node:assert/strict';
import test from 'node:test';
import {getProperty,listProperties,getFluidDimensionProperty,registerProperty,isAllowlistedDesignControlStyle} from '../core/property-registry.js';
import {parseInspectorFluidDimension,formatInspectorFluidDimension,previewFluidDimension,getInspectorValueContract,normalizeInspectorValue} from '../core/property-values.js';
import {resolveNodeStyle,applyNodeStyle} from '../core/canvas-engine.js';
import {createDocument} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {captureStyleSnapshot,applyStyleSnapshot} from '../core/style-snapshot.js';
import {validateInspectorStyleContract} from '../core/inspector-style-contract.js';
import {validatePublishDocument} from '../../../src/core/editor-validation.ts';

const hero='clamp(2rem, calc(1rem + 3vw), 4rem)';
const width='min(80vw, 600px)';
const gap='clamp(8px, 2vw, 24px)';
test('fluid dimension controls are finite, bounded, canonical and restricted to relevant properties',()=>{
 const eligible=listProperties().filter(p=>p.fluidUnits?.length);
 assert.equal(eligible.length,17);
 for(const key of ['inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize'])assert.ok(eligible.some(property=>property.key===key),key);
 for(const property of eligible){
  const contract=getInspectorValueContract(property);
  assert.deepEqual(contract.fluidFunctions,['clamp','min','max']);assert.ok(Object.isFrozen(property.fluidUnits));
  assert.equal(getFluidDimensionProperty(property.key),property);
  for(const valid of ['clamp(8px, 2vw, 24px)','min(80vw, 50px)','max(10px, 3vw)','clamp(1rem, calc(0.5rem + 2vw), 3rem)']){
   assert.equal(normalizeInspectorValue(property,valid),valid,property.id);
   assert.equal(formatInspectorFluidDimension(property,parseInspectorFluidDimension(property,valid)),valid);
  }
  for(const bad of ['clamp(8px, var(--hack), 24px)','clamp(8px, calc(1px * 9vw), 24px)','clamp(8px, calc(50% + 2vw), 24px)','clamp(24px, 2vw, 8px)','clamp(2rem, 2vw, 8px)','min(1px, 2px, 3px)','min(url(/private), 4px)','max(10px, -1vw)','min(8px, 0x10px)','max(5px, 2e3px)','min(1px, 10000000px)','min(1.12345px, 2vw)','clamp(8px, 2vw, 24px);color:red','min(10vh, 30px)','max(10px, 10dvh)','min(8px, min(2px, 3px))']){
   assert.equal(parseInspectorFluidDimension(property,bad),null,bad);assert.throws(()=>normalizeInspectorValue(property,bad),undefined,bad);
  }
 }
 const font=getProperty('typography.fontSize');
 assert.equal(normalizeInspectorValue(font,' clamp(2.00rem,calc(01rem + 3.000vw), 4rem) '),hero);
 assert.equal(normalizeInspectorValue(font,'24px'),'24px');assert.equal(normalizeInspectorValue(font,'2vw'),'2vw');
 assert.throws(()=>normalizeInspectorValue(font,'clamp(1px, 3vw, 513px)'));
 assert.throws(()=>normalizeInspectorValue(font,'clamp(1rem, 101vw, 3rem)'));
 assert.throws(()=>normalizeInspectorValue(getProperty('position.x'),'min(1px, 2vw)'));
 assert.equal(normalizeInspectorValue(getProperty('position.x'),'-10px'),'-10px');
 assert.equal(normalizeInspectorValue(getProperty('size.height'),'100vh'),'100vh');
 for(const id of ['size.width','size.minWidth','size.maxWidth'])for(const keyword of ['min-content','max-content','fit-content'])assert.equal(normalizeInspectorValue(getProperty(id),keyword),keyword);
 assert.equal(normalizeInspectorValue(getProperty('size.maxWidth'),'none'),'none');
 assert.throws(()=>normalizeInspectorValue(getProperty('size.width'),'none'));
 assert.throws(()=>normalizeInspectorValue(getProperty('size.height'),'fit-content'));
 assert.throws(()=>normalizeInspectorValue(getProperty('typography.fontSize'),'fit-content'));
});
test('fluid style commands use responsive inheritance, preserve native CSS, copy appearance and reset history',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'heading',parentId:root,authored:true,props:{text:'Fluid type',level:2}}});
 const id=state.selection.primaryId,node=()=>activePage(state).nodes[id];
 const update=(device,patch)=>execute(state,{type:'responsive.set',payload:{nodeId:id,device,patch}});
 update('desktop',{fontSize:hero,width,maxWidth:'fit-content'});
 update('tablet',{fontSize:'clamp(1rem, 2vw, 2rem)'});
 assert.equal(resolveNodeStyle(node(),'mobile').fontSize,'clamp(1rem, 2vw, 2rem)');
 assert.equal(resolveNodeStyle(node(),'desktop').fontSize,hero);
 const canvas={style:{}};const model=applyNodeStyle(canvas,node(),'desktop',{viewportWidth:1200});
 assert.equal(model.fontSize,hero);assert.equal(model.width,width);assert.equal(canvas.style.fontSize,'clamp(2rem, calc(1rem + 36px), 4rem)');
 assert.equal(canvas.style.width,'min(960px, 600px)');assert.equal(canvas.style.maxWidth,'fit-content');
 assert.equal(previewFluidDimension(getProperty('typography.fontSize'),hero,390),'clamp(2rem, calc(1rem + 11.7px), 4rem)');
 assert.equal(previewFluidDimension(getProperty('typography.fontSize'),'3vw',390),'3vw','legacy scalar CSS remains untouched');
 const stable=structuredClone(state.document);
 assert.throws(()=>update('mobile',{fontSize:'clamp(2rem, var(--hack), 4rem)',width:'50%'}));assert.deepEqual(state.document,stable);
 update('mobile',{fontSize:'20px'});assert.equal(resolveNodeStyle(node(),'mobile').fontSize,'20px');
 execute(state,{type:'history.undo'});assert.equal(resolveNodeStyle(node(),'mobile').fontSize,'clamp(1rem, 2vw, 2rem)');
 execute(state,{type:'history.redo'});assert.equal(resolveNodeStyle(node(),'mobile').fontSize,'20px');
 update('mobile',{fontSize:undefined});assert.equal(resolveNodeStyle(node(),'mobile').fontSize,'clamp(1rem, 2vw, 2rem)');
 assert.equal(validateInspectorStyleContract(node()),true);assert.equal(validatePublishDocument(state.document,activePage(state).id),null);
 const forged=structuredClone(state.document);forged.pages[activePage(state).id].nodes[id].responsive.desktop.fontSize='clamp(1rem, 2vw, 1000rem)';
 assert.equal(validatePublishDocument(forged,activePage(state).id),'INVALID_INSPECTOR_STYLE');
 const legacySnapshot=captureStyleSnapshot({id:'legacy',type:'text',style:{fontSize:'clamp(36px,5.5vw,66px)'}});
 assert.equal(legacySnapshot.style.fontSize,'clamp(36px, 5.5vw, 66px)');
 assert.deepEqual(captureStyleSnapshot({id:'legacy',style:{fontSize:'clamp(1rem, var(--hack), 4rem)'}}).style,{});
 assert.deepEqual(applyStyleSnapshot({id:'target',style:{}},{...legacySnapshot,style:{fontSize:'clamp(1rem, var(--hack), 4rem)'}}).style,{});
 const snapshot=captureStyleSnapshot(node());assert.equal(snapshot.responsive.desktop.fontSize,hero);assert.equal(snapshot.responsive.desktop.width,undefined);
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,authored:true,props:{text:'Target'}}});
 const target=state.selection.primaryId;execute(state,{type:'responsive.set',payload:{nodeId:target,device:'desktop',patch:{width:'320px'}}});
 execute(state,{type:'style.snapshot.apply',payload:{nodeId:target,snapshot}});
 const copied=activePage(state).nodes[target];assert.equal(copied.responsive.desktop.fontSize,hero);assert.equal(copied.responsive.desktop.width,'320px');assert.equal(validateInspectorStyleContract(copied),true);
 execute(state,{type:'element.add',payload:{type:'section',parentId:root,authored:true}});
 const section=state.selection.primaryId;execute(state,{type:'responsive.set',payload:{nodeId:section,device:'desktop',patch:{gap,display:'flex'}}});
 assert.equal(resolveNodeStyle(activePage(state).nodes[section],'mobile').gap,gap);
 const rootNode=activePage(state).nodes[root];assert.ok(!listProperties({nodeType:rootNode.type}).some(p=>p.key==='overflow'||p.key==='flexBasis'));
});

test('logical intrinsic dimensions register, validate, and reject unsupported keywords',()=>{
 for(const key of ['inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize']){
  const builtIn=getProperty('size.'+key);
  const keywords=['min-content','max-content','fit-content',...(key.startsWith('max')?['none']:[])];
  const registered=registerProperty({id:'test.logical.'+key,key,group:'size',label:key,type:'dimension',responsive:true,command:'responsive.set',units:['px','%'],intrinsicKeywords:keywords,appliesTo:['text']});
  assert.deepEqual(registered.intrinsicKeywords,keywords);
  for(const keyword of keywords){
   assert.equal(normalizeInspectorValue(builtIn,keyword),keyword);
   assert.equal(normalizeInspectorValue(registered,keyword),keyword);
   assert.equal(isAllowlistedDesignControlStyle(key,keyword,'text'),true);
  }
  assert.equal(isAllowlistedDesignControlStyle(key,'fit-content(url(/private))','text'),false);
  if(!key.startsWith('max'))assert.throws(()=>normalizeInspectorValue(registered,'none'));
 }
 assert.throws(()=>registerProperty({id:'test.logical.invalid',key:'inlineSize',group:'size',label:'Invalid',type:'dimension',responsive:true,command:'responsive.set',units:['px'],intrinsicKeywords:['none']}),/belső méret/);
});

import {normalizeContainerResponsive,containerResponsiveAttributes} from '../core/container-responsive.js';

test('container responsive rules are bounded, typed and only eligible on native layout nodes',()=>{
 const node={type:'grid',metadata:{containerResponsive:{version:1,measure:true,threshold:480,mode:'grid2'}}};
 assert.deepEqual(containerResponsiveAttributes(node),{'data-creator-container-measure':'1','data-creator-container-rule':'480-grid2'});
 assert.deepEqual(containerResponsiveAttributes({type:'text'}),{});
 for(const value of [
  {...node.metadata.containerResponsive,threshold:481},
  {...node.metadata.containerResponsive,measure:1},
  {...node.metadata.containerResponsive,mode:'display:none'},
  {...node.metadata.containerResponsive,rawCss:'x'},
 ]){assert.throws(()=>normalizeContainerResponsive(value,node));assert.deepEqual(containerResponsiveAttributes({...node,metadata:{containerResponsive:value}}),{});}
 assert.throws(()=>normalizeContainerResponsive(node.metadata.containerResponsive,{type:'image'}));
});
