import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VIEWPORT_WIDTHS,deviceForViewportWidth,normalizePreviewWidth} from '../core/viewport-width.js';
test('custom viewport accepts bounded integer widths and uses exact public breakpoints',()=>{
 for(const [w,d] of [[240,'mobile'],[700,'mobile'],[701,'tablet'],[900,'tablet'],[901,'desktop'],[2560,'desktop']]){assert.equal(normalizePreviewWidth(String(w)),w);assert.equal(deviceForViewportWidth(w),d)}
 for(const [d,w] of Object.entries(VIEWPORT_WIDTHS))assert.equal(deviceForViewportWidth(w),d);
 for(const invalid of ['',null,[],{},true,Infinity,239,2561,701.5,'0x300','3e2','300.0','+300','03000'])assert.equal(normalizePreviewWidth(invalid),null);
});

import {createDocument} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
test('direct style commands enforce registered input types atomically without mutating untouched legacy values',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,style:{legacyStyle:'unchanged'}}});const id=state.selection.primaryId;
 const before=JSON.stringify(state.document),history=state.history.past.length;
 for(const [type,patch] of [['responsive.set',{fontSize:'bad-value'}],['responsive.set',{opacity:'0x1'}],['style.set',{color:'javascript:alert(1)'}],['style.set',{prototype:{unsafe:true}}],['style.set',{unknown:{unsafe:true}}]]){
  assert.throws(()=>execute(state,{type,payload:{nodeId:id,device:'mobile',patch}}));assert.equal(JSON.stringify(state.document),before);assert.equal(state.history.past.length,history);
 }
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{fontSize:'20px',opacity:.8}}});
 assert.equal(activePage(state).nodes[id].responsive.mobile.fontSize,'20px');assert.equal(activePage(state).nodes[id].style.legacyStyle,'unchanged');
 execute(state,{type:'history.undo'});assert.equal(JSON.stringify(state.document),before);
});

import {planResponsiveScopeActions} from '../ui/responsive-group-reset.js';
import {listProperties} from '../core/property-registry.js';
import {normalizeInspectorValue} from '../core/property-values.js';
import {executeBatch} from '../core/commands.js';
test('breakpoint batch copy and clear are explicit, scoped, atomic and preserve unrelated values',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,props:{text:'Keep'}}});
 const id=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{backgroundColor:'#123456',fontSize:'24px'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{fontSize:'12px',opacity:.8}}});
 const options={source:'desktop',target:'mobile',propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue};
 const before=JSON.stringify(state.document),history=state.history.past.length;
 const plan=planResponsiveScopeActions([activePage(state).nodes[id]],options);
 assert.equal(plan.changes.length,2);assert.equal(JSON.stringify(state.document),before);
 executeBatch(state,plan.actions,{atomic:true});
 assert.equal(activePage(state).nodes[id].responsive.mobile.fontSize,'24px');
 assert.equal(activePage(state).nodes[id].responsive.mobile.opacity,.8);
 assert.equal(activePage(state).nodes[id].responsive.desktop.fontSize,'24px');
 assert.equal(activePage(state).nodes[id].props.text,'Keep');
 assert.equal(state.history.past.length,history+1);
 execute(state,{type:'history.undo'});assert.equal(JSON.stringify(state.document),before);
 const clear=planResponsiveScopeActions([activePage(state).nodes[id]],{...options,source:'mobile',target:'mobile',mode:'clear'});
 assert.equal(clear.changes.length,2);
 executeBatch(state,clear.actions,{atomic:true});
 assert.deepEqual(activePage(state).nodes[id].responsive.mobile,{});
 assert.equal(activePage(state).nodes[id].responsive.desktop.fontSize,'24px');
 execute(state,{type:'history.undo'});assert.equal(JSON.stringify(state.document),before);
 assert.throws(()=>planResponsiveScopeActions([activePage(state).nodes[id]],{...options,isLocked:()=>true}),/zárolt/);
 assert.throws(()=>planResponsiveScopeActions([activePage(state).nodes[id]],{...options,target:'desktop'}));
});
test('breakpoint batch excludes unregistered, asset and malformed source values without inventing inherited overrides',()=>{
 const n={id:'n',type:'text',responsive:{desktop:{fontSize:'24px',opacity:'bad',backgroundAssetId:'none',legacy:'x'},tablet:{fontSize:'18px'},mobile:{}}};
 const p=planResponsiveScopeActions([n],{source:'desktop',target:'mobile',propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue});
 assert.deepEqual(p.actions[0].payload.patch,{fontSize:'24px'});assert.equal(p.skipped.length,3);
 const inherited=planResponsiveScopeActions([n],{source:'mobile',target:'tablet',propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue});
 assert.equal(inherited.actions.length,0);
});

import {PREVIEW_DEVICE_PRESETS,PREVIEW_HEIGHTS,previewDimensions,comparisonViewports,previewWidthsFromParams} from '../core/viewport-width.js';
test('one shared preset catalog uses real breakpoint dimensions and rejects mismatched remembered widths',()=>{
 assert.equal(PREVIEW_DEVICE_PRESETS.length,8);
 assert.equal(new Set(PREVIEW_DEVICE_PRESETS.map(p=>p.id)).size,8);
 for(const p of PREVIEW_DEVICE_PRESETS)assert.deepEqual(previewDimensions(p.width,p.height),{width:p.width,height:p.height,device:deviceForViewportWidth(p.width)});
 assert.deepEqual(previewDimensions(1024,768),{width:1024,height:768,device:'desktop'});
 for(const [w,h] of [[239,900],[1440,2561],['3e2',900],[390,''],[null,900],[900,390.5]])assert.equal(previewDimensions(w,h),null);
 assert.deepEqual(previewWidthsFromParams(new URLSearchParams('desktopWidth=1920&tabletWidth=834&mobileWidth=701')),{desktop:1920,tablet:834});
 assert.deepEqual(comparisonViewports({mobile:{width:430,height:932},tablet:{width:1440,height:900}}),[{device:'desktop',width:1440,height:PREVIEW_HEIGHTS.desktop},{device:'tablet',width:768,height:PREVIEW_HEIGHTS.tablet},{width:430,height:932,device:'mobile'}]);
});
