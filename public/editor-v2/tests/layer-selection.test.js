import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,getPage} from '../core/schema.js';
import {createEditorState,setSelection} from '../core/state.js';
import {execute,executeBatch} from '../core/commands.js';
import {layerSelectionPlan,planBulkLayerChange} from '../core/layer-selection.js';
import {isVisibleOnDevice} from '../core/visibility.js';
function setup(){
 const state=createEditorState(createDocument()),p=()=>getPage(state.document),root=p().rootId;
 const add=(type,parentId)=>{execute(state,{type:'element.add',payload:{type,parentId}});return state.selection.primaryId};
 const container=add('section',root),a=add('text',container),b=add('heading',container),other=add('text',root);
 return {state,p,root,container,a,b,other};
}
test('selection plans preserve canonical siblings, children, inverted selection and matched IDs without editing the model',()=>{
 const {state,p,root,container,a,b,other}=setup(),before=structuredClone(state.document);
 const selection={ids:[a],primaryId:a};
 assert.deepEqual(layerSelectionPlan(p(),selection,'siblings'),[a,b]);
 assert.deepEqual(layerSelectionPlan(p(),selection,'invert'),[b]);
 assert.deepEqual(layerSelectionPlan(p(),{ids:[container],primaryId:container},'children'),[a,b]);
 assert.deepEqual(layerSelectionPlan(p(),{ids:[root],primaryId:root},'siblings'),[container,other]);
 assert.deepEqual(layerSelectionPlan(p(),selection,'matches',[root,a,a,'missing',other]),[a,other]);
 assert.deepEqual(layerSelectionPlan(p(),selection,'clear'),[]);
 assert.deepEqual(state.document,before);
});
test('bulk responsive visibility creates one history entry, no-op is inert and one undo/redo restores both layers',()=>{
 const {state,p,a,b}=setup();setSelection(state,[a,b],a);
 const plan=planBulkLayerChange(p(),state.selection,'hide','mobile'),prior=state.history.past.length;
 assert.equal(plan.actions.length,2);
 executeBatch(state,plan.actions,{label:'Bulk hide'});
 assert.equal(state.history.past.length,prior+1);assert.equal(isVisibleOnDevice(p().nodes[a],'mobile'),false);
 assert.equal(isVisibleOnDevice(p().nodes[b],'mobile'),false);assert.equal(isVisibleOnDevice(p().nodes[a],'desktop'),true);
 assert.equal(planBulkLayerChange(p(),state.selection,'hide','mobile').actions.length,0);
 execute(state,{type:'history.undo'});assert.equal(isVisibleOnDevice(p().nodes[a],'mobile'),true);assert.equal(isVisibleOnDevice(p().nodes[b],'mobile'),true);
 execute(state,{type:'history.redo'});assert.equal(isVisibleOnDevice(p().nodes[a],'mobile'),false);assert.equal(isVisibleOnDevice(p().nodes[b],'mobile'),false);
});
test('bulk lock and unlock order protects parent/descendant constraints',()=>{
 const {state,p,container,a}=setup();setSelection(state,[container,a],a);
 let plan=planBulkLayerChange(p(),state.selection,'lock');
 assert.deepEqual(plan.actions.map(action=>action.payload.nodeId),[a,container]);
 executeBatch(state,plan.actions,{label:'Bulk lock'});assert.equal(p().nodes[a].locked,true);assert.equal(p().nodes[container].locked,true);
 plan=planBulkLayerChange(p(),state.selection,'unlock');
 assert.deepEqual(plan.actions.map(action=>action.payload.nodeId),[container,a]);
 executeBatch(state,plan.actions,{label:'Bulk unlock'});assert.equal(p().nodes[a].locked,false);assert.equal(p().nodes[container].locked,false);
 execute(state,{type:'history.undo'});assert.equal(p().nodes[a].locked,true);assert.equal(p().nodes[container].locked,true);
});
test('bulk changes reject locked target, external locked ancestor, root, and stale selection atomically',()=>{
 const {state,p,root,container,a,b,other}=setup();
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:true}});
 for(const ids of [[other,a],[root,other],['missing',other]]){
  assert.deepEqual(planBulkLayerChange(p(),{ids},'hide','desktop').actions,[]);
 }
 assert.equal(planBulkLayerChange(p(),{ids:[a,b]},'lock').actions.length,0);
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:false}});
 execute(state,{type:'element.lock.set',payload:{nodeId:a,locked:true}});
 execute(state,{type:'element.lock.set',payload:{nodeId:container,locked:true}});
 assert.equal(planBulkLayerChange(p(),{ids:[a]},'unlock').actions.length,0);
});
