import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument, getPage} from '../core/schema.js';
import {execute} from '../core/commands.js';
import {createEditorState} from '../core/state.js';
import {layerDropIntent,resolveLayerDrop} from '../core/layer-drop.js';

function setup(){
 const state=createEditorState(createDocument()),p=()=>getPage(state.document),root=p().rootId;
 const add=(type,parentId)=>{execute(state,{type:'element.add',payload:{type,parentId}});return state.selection.primaryId};
 const left=add('section',root), right=add('section',root), a=add('text',left), b=add('text',right),
  c=add('text',right), inner=add('container',right), locked=add('text',inner);
 return {state,p,root,left,right,inner,locked,a,b,c};
}

test('row geometry distinguishes before, inside and after for mouse and touch',()=>{
 const {p,root,a,right,b}=setup(),box={top:100,height:40};
 assert.equal(layerDropIntent(p(),a,right,105,box),'before');
 assert.equal(layerDropIntent(p(),a,right,120,box),'inside');
 assert.equal(layerDropIntent(p(),a,right,136,box),'after');
 assert.equal(layerDropIntent(p(),a,b,119,box),'before');
 assert.equal(layerDropIntent(p(),a,b,120,box),'after');
 assert.equal(layerDropIntent(p(),a,right,0,box),'inside');
 assert.equal(layerDropIntent(p(),a,root,102,box),'inside');
});
test('cross-parent drop before or after a leaf uses the canonical hierarchy command and one history entry',()=>{
 for(const placement of ['before','after']){
  const {p,state,a,left,right,b,c,inner}=setup();
  const action=resolveLayerDrop(p(),a,b,placement);
  assert.equal(action.type,'hierarchy.reparent');assert.equal(action.payload.parentId,right);
  const old=state.history.past?.length??state.history.undoStack?.length;
  execute(state,action);
  const expected=placement==='before'?[a,b,c,inner]:[b,a,c,inner];
  assert.deepEqual(p().nodes[right].children,expected);
  assert.deepEqual(p().nodes[left].children,[]);
  if(old!==undefined)assert.equal(state.history.past?.length??state.history.undoStack?.length,old+1);
  execute(state,{type:'history.undo'});assert.deepEqual(p().nodes[left].children,[a]);
  execute(state,{type:'history.redo'});assert.deepEqual(p().nodes[right].children,expected);
 }
});
test('same-parent indices are post-removal and adjacent no-op drops do not create an action',()=>{
 const {p,state,right,b,c,inner}=setup();
 assert.equal(resolveLayerDrop(p(),b,c,'before'),null);
 assert.equal(resolveLayerDrop(p(),c,b,'after'),null);
 assert.equal(resolveLayerDrop(p(),inner,right,'inside'),null);
 const action=resolveLayerDrop(p(),b,c,'after');
 assert.deepEqual(action,{type:'hierarchy.reorder',payload:{nodeId:b,index:1}});
 execute(state,action);
 assert.deepEqual(p().nodes[right].children,[c,b,inner]);
});
test('invalid targets are inert for every placement including cycles, locks and missing rows',()=>{
 const {p,root,left,right,inner,locked,a,b}=setup(),doc=p();
 doc.nodes[inner].locked=true;
 for(const placement of ['before','after','inside']){
  for(const [from,to] of [[root,right],[left,a],[left,left],[a,locked],[locked,right],[a,'missing'],['missing',b]]){
   assert.equal(resolveLayerDrop(doc,from,to,placement),null,[from,to,placement].join(':'));
  }
 }
 assert.equal(resolveLayerDrop(doc,a,root,'before'),null);
 assert.equal(resolveLayerDrop(doc,a,b,'inside'),null);
 const docWithBrokenLineage=structuredClone(doc);
 docWithBrokenLineage.nodes[left].parentId=right;
 assert.equal(resolveLayerDrop(docWithBrokenLineage,a,b,'after'),null);
});
