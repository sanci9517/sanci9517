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
import {compileAuthoredBreakpointRegistry,authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS} from '../core/authored-breakpoint-registry.js';
test('reviewed authored bulk copy/clear only plans exact explicit registry destinations',()=>{
 const small=authoredBreakpointId('81000000-0000-4000-8000-000000000022');const registry=compileAuthoredBreakpointRegistry({version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item,...item.id==='tablet'?{maxWidth:880}:{}})),{id:small,label:'Kis nézet',maxWidth:480}]});
 const node={id:'n',type:'text',responsive:{desktop:{width:'280px'},tablet:{width:'220px'},mobile:{fontSize:'18px'},[small]:{width:'120px'}}};const before=JSON.stringify(node);const options={source:small,target:'tablet',registry,propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue};
 const copy=planResponsiveScopeActions([node],options);assert.equal(copy.changes.length,1);assert.equal(copy.changes[0].before,'220px');assert.equal(copy.changes[0].after,'120px');assert.deepEqual(copy.actions[0].payload,{nodeId:'n',device:'tablet',patch:{width:'120px'}});
 const clear=planResponsiveScopeActions([node],{...options,target:small,mode:'clear'});assert.deepEqual(clear.actions[0].payload,{nodeId:'n',device:small,patch:{width:undefined}});assert.equal(clear.changes[0].before,'120px');assert.equal(JSON.stringify(node),before);
 const customTarget=planResponsiveScopeActions([node],{...options,source:'desktop',target:small});assert.equal(customTarget.actions[0].payload.device,small);assert.deepEqual(customTarget.actions[0].payload.patch,{width:'280px'});
 assert.throws(()=>planResponsiveScopeActions([node],{...options,target:'unknown'}));assert.throws(()=>planResponsiveScopeActions([node],{...options,registry:undefined}));assert.throws(()=>planResponsiveScopeActions([node],{...options,isLocked:()=>true}),/zárolt/);
});

test('breakpoint batch excludes unregistered, asset and malformed source values without inventing inherited overrides',()=>{
 const n={id:'n',type:'text',responsive:{desktop:{fontSize:'24px',opacity:'bad',backgroundAssetId:'none',legacy:'x'},tablet:{fontSize:'18px'},mobile:{}}};
 const p=planResponsiveScopeActions([n],{source:'desktop',target:'mobile',propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue});
 assert.deepEqual(p.actions[0].payload.patch,{fontSize:'24px'});assert.equal(p.skipped.length,3);
 const inherited=planResponsiveScopeActions([n],{source:'mobile',target:'tablet',propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue});
 assert.equal(inherited.actions.length,0);
});

import {PREVIEW_DEVICE_PRESETS,PREVIEW_HEIGHTS,previewDimensions,comparisonViewports,previewWidthsFromParams,previewHeightsFromParams,isValidCustomDevicePresets,normalizeCustomDevicePresets,customDevicePresetId,MAX_CUSTOM_DEVICE_PRESETS} from '../core/viewport-width.js';
test('one shared preset catalog uses real breakpoint dimensions and rejects mismatched remembered widths',()=>{
 assert.equal(PREVIEW_DEVICE_PRESETS.length,8);
 assert.equal(new Set(PREVIEW_DEVICE_PRESETS.map(p=>p.id)).size,8);
 for(const p of PREVIEW_DEVICE_PRESETS)assert.deepEqual(previewDimensions(p.width,p.height),{width:p.width,height:p.height,device:deviceForViewportWidth(p.width)});
 assert.deepEqual(previewDimensions(1024,768),{width:1024,height:768,device:'desktop'});
 for(const [w,h] of [[239,900],[1440,2561],['3e2',900],[390,''],[null,900],[900,390.5]])assert.equal(previewDimensions(w,h),null);
 assert.deepEqual(previewWidthsFromParams(new URLSearchParams('desktopWidth=1920&tabletWidth=834&mobileWidth=701')),{desktop:1920,tablet:834});
 assert.deepEqual(previewHeightsFromParams(new URLSearchParams('desktopHeight=1080&tabletHeight=1194&mobileHeight=932')),{desktop:1080,tablet:1194,mobile:932});
 assert.deepEqual(previewHeightsFromParams(new URLSearchParams('desktopHeight=2561&tabletHeight=8e2&mobileHeight=239')),{});
 assert.deepEqual(comparisonViewports({mobile:{width:430,height:932},tablet:{width:1440,height:900}}),[{device:'desktop',width:1440,height:PREVIEW_HEIGHTS.desktop},{device:'tablet',width:768,height:PREVIEW_HEIGHTS.tablet},{width:430,height:932,device:'mobile'}]);
});
test('custom device presets have bounded safe ids, labels and real CSS dimensions',()=>{
 const presets=[{id:'custom-iphone-mini',label:'Saját telefon',width:375,height:812},{id:'custom-stream-tablet',label:'Stream tablet',width:1024,height:768}];
 assert.equal(isValidCustomDevicePresets(presets),true);
 assert.deepEqual(normalizeCustomDevicePresets(presets),presets);
 assert.deepEqual(normalizeCustomDevicePresets({}),[]);
 assert.equal(isValidCustomDevicePresets([...presets,...Array.from({length:MAX_CUSTOM_DEVICE_PRESETS-1},(_,i)=>({id:`custom-${i}`,label:`Preset ${i}`,width:375+i,height:700+i}))]),false,'the account preference cap cannot be bypassed');
 for(const candidate of [
  [{...presets[0],id:'iphone'}],[...presets,{...presets[1],id:presets[0].id}],
  [{...presets[0],label:' Stream'}],[{...presets[0],label:'x'.repeat(33)}],
  [{...presets[0],label:'bad\nname'}],[{...presets[0],width:239}],
  [{...presets[0],height:2561}],[{...presets[0],width:375.5}],
  [{...presets[0],width:'375'}],[{...presets[0],label:'Stream tablet'},{...presets[1],label:'stream TABLET'}],
  Array(MAX_CUSTOM_DEVICE_PRESETS+1).fill(presets[0]),null
 ])assert.equal(isValidCustomDevicePresets(candidate),false,JSON.stringify(candidate));
 assert.equal(customDevicePresetId('a8f3-12ef'), 'custom-a8f3-12ef');
 assert.equal(customDevicePresetId('bad input'), 'custom-badinput');
 assert.equal(customDevicePresetId('!!!'), null);
});
