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
