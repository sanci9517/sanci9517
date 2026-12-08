import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument, getPage} from '../core/schema.js';
import {execute} from '../core/commands.js';
import {createEditorState,markSaved} from '../core/state.js';
import {layerDropIntent,resolveLayerDrop,resolveLayerMove} from '../core/layer-drop.js';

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

test('cross-parent previews observe the canonical depth cap for the entire moved subtree',()=>{
 const {p,state,root,left,right,inner}=setup();
 // A root-relative depth-126 parent accepts a 1-level subtree (126+1+1=128).
 let target=right;
 for(let depth=2;depth<=126;depth++){
  execute(state,{type:'element.add',payload:{type:'container',parentId:target}});
  target=state.selection.primaryId;
 }
 const permitted=resolveLayerDrop(p(),left,target,'inside');
 assert.equal(permitted?.type,'hierarchy.reparent');
 execute(state,permitted);
 execute(state,{type:'history.undo'});
 execute(state,{type:'element.add',payload:{type:'container',parentId:target}});
 const tooDeep=state.selection.primaryId;
 assert.equal(resolveLayerDrop(p(),left,tooDeep,'inside'),null);
 assert.equal(resolveLayerDrop(p(),left,tooDeep,'before')?.type,'hierarchy.reparent');
 assert.equal(resolveLayerDrop(p(),left,tooDeep,'after')?.type,'hierarchy.reparent');
 assert.equal(p().nodes[left].parentId,root);
 assert.equal(p().nodes[inner].parentId,right);
});

test('malformed subtree and child-list relationships never advertise a cross-parent drop',()=>{
 const {p,left,right,a}=setup();
 for(const corrupt of [
  doc=>{doc.nodes[a].children=null},
  doc=>{doc.nodes[a].parentId=right},
  doc=>{doc.nodes[left].children.push(a)},
  doc=>{doc.nodes[left].children.push('missing')},
  doc=>{doc.nodes[left].children.push(left)},
  doc=>{doc.nodes[right].children='not-a-list'},
 ]){
  const doc=structuredClone(p());corrupt(doc);
  assert.equal(resolveLayerDrop(doc,left,right,'inside'),null);
 }
});

test('keyboard and Inspector moves share reparent validation and reversible history',()=>{
 const {p,state,root,left,right,inner,b,c}=setup();
 assert.equal(resolveLayerMove(p(),root,'down'),null);
 assert.equal(resolveLayerMove(p(),b,'up'),null);
 assert.equal(resolveLayerMove(p(),c,'indent'),null,'a text leaf cannot contain another layer');
 assert.deepEqual(resolveLayerMove(p(),right,'indent'),resolveLayerDrop(p(),right,left,'inside'));
 execute(state,resolveLayerMove(p(),right,'indent'));
 assert.equal(p().nodes[right].parentId,left);
 execute(state,resolveLayerMove(p(),right,'outdent'));
 assert.deepEqual(p().nodes[root].children,[left,right]);
 execute(state,{type:'history.undo'});assert.equal(p().nodes[right].parentId,left);
 execute(state,{type:'history.redo'});assert.equal(p().nodes[right].parentId,root);
 p().nodes[left].locked=true;
 assert.equal(resolveLayerMove(p(),right,'indent'),null);
 assert.deepEqual(resolveLayerMove(p(),right,'up'),{type:'hierarchy.reorder',payload:{nodeId:right,index:0}});
 p().nodes[inner].locked=true;
 assert.equal(resolveLayerMove(p(),inner,'outdent'),null);
});
test('indent refuses a subtree whose deepest child would exceed the hierarchy cap',()=>{
 const {p,state,right}=setup();
 let parent=right;
 for(let depth=2;depth<=125;depth++){
  execute(state,{type:'element.add',payload:{type:'container',parentId:parent}});
  parent=state.selection.primaryId;
 }
 const add=parentId=>{execute(state,{type:'element.add',payload:{type:'container',parentId}});return state.selection.primaryId};
 add(parent);const source=add(parent),child=add(source),leaf=add(child);
 assert.equal(p().nodes[leaf].parentId,child);
 assert.equal(resolveLayerMove(p(),source,'indent'),null);
 assert.equal(resolveLayerMove(p(),source,'outdent')?.payload.parentId,p().nodes[parent].parentId);
 assert.equal(p().nodes[source].parentId,parent);
});

test('direct commands enforce the same index, cycle, type and lock policy without mutating draft or history',()=>{
 const {p,state,root,left,right,inner,locked,a,b}=setup();
 p().nodes[inner].locked=true;
 const before=structuredClone(state);
 const invalid=[
  {type:'hierarchy.reparent',payload:{nodeId:root,parentId:left}},
  {type:'hierarchy.reparent',payload:{nodeId:left,parentId:left}},
  {type:'hierarchy.reparent',payload:{nodeId:right,parentId:inner}},
  {type:'hierarchy.reparent',payload:{nodeId:left,parentId:a}},
  {type:'hierarchy.reparent',payload:{nodeId:a,parentId:b}},
  {type:'hierarchy.reparent',payload:{nodeId:locked,parentId:left}},
  {type:'hierarchy.reparent',payload:{nodeId:a,parentId:inner}},
  {type:'hierarchy.reorder',payload:{nodeId:root,index:0}},
  {type:'hierarchy.reorder',payload:{nodeId:'other-site-node',index:0}},
  ...[-1,4,0.5,NaN,null,'0'].flatMap(index=>[
   {type:'hierarchy.reorder',payload:{nodeId:b,index}},
   {type:'hierarchy.reparent',payload:{nodeId:a,parentId:right,index}},
  ]),
 ];
 for(const action of invalid){
  assert.throws(()=>execute(state,action),Error,JSON.stringify(action));
  for(const key of ['document','history','selection','persistence'])assert.deepEqual(state[key],before[key]);
 }
});

test('direct no-op reparent/reorder preserve clean state, selection, and redo branch',()=>{
 const {p,state,left,right,b,inner}=setup();
 markSaved(state);
 execute(state,{type:'hierarchy.reorder',payload:{nodeId:b,index:1}});
 execute(state,{type:'history.undo'});
 assert.equal(state.persistence.dirty,false);
 const before=structuredClone(state);
 execute(state,{type:'hierarchy.reorder',payload:{nodeId:b,index:0}});
 execute(state,{type:'hierarchy.reorder',payload:{nodeId:inner}});
 execute(state,{type:'hierarchy.reparent',payload:{nodeId:inner,parentId:right,index:2}});
 execute(state,{type:'hierarchy.reparent',payload:{nodeId:left,parentId:p().rootId,index:0}});
 for(const key of ['document','history','selection','persistence'])assert.deepEqual(state[key],before[key]);
 execute(state,{type:'history.redo'});
 assert.notDeepEqual(state.document,before.document);
});

test('locked sibling can be a positional anchor but never an inside destination',()=>{
 const {p,state,left,right,inner,c,b,a}=setup();
 p().nodes[b].locked=true;
 const lockedBefore=structuredClone(p().nodes[b]);
 assert.equal(resolveLayerDrop(p(),a,b,'inside'),null);
 assert.deepEqual(resolveLayerDrop(p(),c,b,'before'),resolveLayerMove(p(),c,'up'));
 execute(state,resolveLayerDrop(p(),a,b,'after'));
 assert.deepEqual(p().nodes[right].children,[b,a,c,inner]);
 assert.deepEqual(p().nodes[left].children,[]);
 assert.deepEqual(p().nodes[b],lockedBefore);
});

test('malformed same-parent and destination links reject both preview and direct command including cyclic ancestry',()=>{
 for(const corrupt of [
  ({doc,a,left})=>{doc.nodes[left].children.push(a)},
  ({doc,a,left})=>{doc.nodes[left].parentId=left},
  ({doc,a,left})=>{doc.nodes[a].children.push('missing')},
  ({doc,right,b})=>{doc.nodes[right].children.push(b)},
  ({doc,right,b})=>{doc.nodes[b].parentId='another-page'},
 ]){
  const {p,state,left,right,a,b}=setup();
  corrupt({doc:p(),a,left,right,b});
  const before=structuredClone(state);
  assert.equal(resolveLayerDrop(p(),a,b,'after'),null);
  assert.throws(()=>execute(state,{type:'hierarchy.reparent',payload:{nodeId:a,parentId:right,index:1}}));
  for(const key of ['document','history','selection','persistence'])assert.deepEqual(state[key],before[key]);
 }
 const {p,state,b,c,right}=setup();
 p().nodes[right].children.push(c);
 assert.equal(resolveLayerMove(p(),b,'down'),null);
 assert.equal(resolveLayerDrop(p(),b,c,'after'),null);
 assert.throws(()=>execute(state,{type:'hierarchy.reorder',payload:{nodeId:b,index:1}}));
});

test('same IDs in two site sessions resolve and move only the active page tree',()=>{
 const {state,p,left,right,a,b}=setup();
 const anotherDocument=structuredClone(state.document);
 anotherDocument.siteId='other-tenant';
 const anotherState=createEditorState(anotherDocument);
 const anotherBefore=structuredClone(anotherState);
 const action=resolveLayerDrop(p(),a,b,'after');
 execute(state,action);
 assert.equal(p().nodes[a].parentId,right);
 assert.equal(getPage(anotherState.document).nodes[a].parentId,left);
 assert.deepEqual(anotherState,anotherBefore);
 execute(state,{type:'history.undo'});
 assert.equal(p().nodes[a].parentId,left);
});
