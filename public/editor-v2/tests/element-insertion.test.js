import assert from 'node:assert/strict';
import test from 'node:test';
import {createDocument,NODE_TYPES} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {containsLockedNode,execute,executeBatch} from '../core/commands.js?v=20261205-studio-tools-v1';
import {resolveElementInsertion} from '../core/element-insertion.js?v=20261202-editor-advanced-v1';
import {MAX_PAGE_HIERARCHY_DEPTH} from '../core/hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import './layer-drop.test.js';

test('new palette items go into a selected container and beside a selected leaf',()=>{
  const state=createEditorState(createDocument());
  let page=activePage(state);
  const rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});
  const sectionId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:sectionId}});
  const firstId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:sectionId}});
  const lastId=state.selection.primaryId;

  assert.deepEqual(resolveElementInsertion(page,sectionId,NODE_TYPES.TEXT),{parentId:sectionId,index:2});
  const insertion=resolveElementInsertion(page,firstId,NODE_TYPES.TEXT);
  assert.deepEqual(insertion,{parentId:sectionId,index:1});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,...insertion}});
  const insertedId=state.selection.primaryId;
  page=activePage(state);
  assert.deepEqual(page.nodes[sectionId].children,[firstId,insertedId,lastId]);

  execute(state,{type:'history.undo'});
  assert.deepEqual(activePage(state).nodes[sectionId].children,[firstId,lastId]);
  execute(state,{type:'history.redo'});
  assert.deepEqual(activePage(state).nodes[sectionId].children,[firstId,insertedId,lastId]);
});

test('no selection or an incompatible parent falls back to the root append position',()=>{
  const state=createEditorState(createDocument());
  const page=activePage(state);
  const rootId=page.rootId;
  assert.deepEqual(resolveElementInsertion(page,null,NODE_TYPES.TEXT),{parentId:rootId,index:0});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});
  const selectedId=state.selection.primaryId;
  assert.deepEqual(resolveElementInsertion(activePage(state),selectedId,NODE_TYPES.SECTION),{parentId:rootId,index:1});
});

test('grouping non-adjacent siblings is rejected atomically to preserve public layer order',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  const ids=[];
  for(const [name,text] of [['Első','Első'],['Középső','Középső'],['Utolsó','Utolsó']]){
    execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name,props:{text}}});
    ids.push(state.selection.primaryId);
  }
  const before=structuredClone(state.document),historyBefore=state.history.past.length;
  assert.throws(()=>execute(state,{type:'hierarchy.group',payload:{nodeIds:[ids[0],ids[2]]}}),/contiguous.*preserve layer order/i);
  assert.deepEqual(state.document,before,'a rejected non-adjacent group leaves the public order untouched');
  assert.equal(state.history.past.length,historyBefore,'a rejected group does not create an undo record');

  execute(state,{type:'hierarchy.group',payload:{nodeIds:[ids[0],ids[1]]}});
  const groupId=state.selection.primaryId;
  assert.deepEqual(activePage(state).nodes[groupId].children,[ids[0],ids[1]],'adjacent nodes still group in source order');
  assert.deepEqual(activePage(state).nodes[rootId].children,[groupId,ids[2]],'grouping preserves the surrounding sibling order');
});

test('wrapping adjacent siblings creates one container without changing their order and is atomic',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  for(const [type,name] of [[NODE_TYPES.TEXT,'Első'],[NODE_TYPES.BUTTON,'Második'],[NODE_TYPES.IMAGE,'Harmadik']])
    execute(state,{type:'element.add',payload:{type,parentId:rootId,name}});
  const [first,second,third]=activePage(state).nodes[rootId].children;
  const beforeInvalid=structuredClone(state.document),historyBeforeInvalid=state.history.past.length;
  assert.throws(()=>execute(state,{type:'hierarchy.wrap',payload:{nodeIds:[first,third]}}),/contiguous.*preserve layer order/i);
  assert.deepEqual(state.document,beforeInvalid,'a non-adjacent wrapper request cannot reorder content');
  assert.equal(state.history.past.length,historyBeforeInvalid,'a rejected wrapper creates no history entry');

  execute(state,{type:'hierarchy.wrap',payload:{nodeIds:[second,first]}});
  const page=activePage(state),wrapperId=state.selection.primaryId,wrapper=page.nodes[wrapperId];
  assert.equal(wrapper.type,NODE_TYPES.CONTAINER);
  assert.equal(wrapper.name,'Wrapper');
  assert.equal(wrapper.parentId,rootId);
  assert.deepEqual(wrapper.children,[first,second],'the wrapper follows source layer order, not selection order');
  assert.deepEqual(page.nodes[rootId].children,[wrapperId,third]);
  assert.deepEqual([page.nodes[first].parentId,page.nodes[second].parentId],[wrapperId,wrapperId]);
  assert.equal(state.history.past.length,historyBeforeInvalid+1,'wrapping is one undoable command');
  const wrapped=structuredClone(state.document);
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,beforeInvalid);
  execute(state,{type:'history.redo'});assert.deepEqual(state.document,wrapped);
});

test('group and wrapper fail atomically when their extra parent would exceed the hierarchy depth cap',()=>{
  const state=createEditorState(createDocument());let parentId=activePage(state).rootId;
  for(let depth=1;depth<MAX_PAGE_HIERARCHY_DEPTH;depth++)parentId=add(state,NODE_TYPES.CONTAINER,parentId);
  const first=add(state,NODE_TYPES.TEXT,parentId),second=add(state,NODE_TYPES.BUTTON,parentId);
  assert.equal(MAX_PAGE_HIERARCHY_DEPTH,128);
  const before=structuredClone(state);
  for(const type of ['hierarchy.group','hierarchy.wrap']){
    assert.throws(()=>execute(state,{type,payload:{nodeIds:[first,second]}}),/maximum hierarchy depth exceeded/i,type);
    for(const key of ['document','history','selection','persistence'])assert.deepEqual(state[key],before[key],`${type} depth refusal preserves ${key}`);
  }
});

test('wrapping refuses mixed-parent and locked selection without touching history or the redo branch',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  const outer=add(state,NODE_TYPES.SECTION,rootId),inside=add(state,NODE_TYPES.TEXT,outer),outside=add(state,NODE_TYPES.BUTTON,rootId);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});const locked=state.selection.primaryId;
  const before=structuredClone(state.document),past=state.history.past.length,future=state.history.future.length;
  assert.throws(()=>execute(state,{type:'hierarchy.wrap',payload:{nodeIds:[inside,outside]}}),/same parent/i);
  assert.deepEqual(state.document,before);assert.equal(state.history.past.length,past);assert.equal(state.history.future.length,future);
  execute(state,{type:'element.lock.set',payload:{nodeId:locked,locked:true}});
  execute(state,{type:'history.undo'});execute(state,{type:'history.redo'});
  execute(state,{type:'selection.set',payload:{ids:[outside,locked]}});
  const beforeLocked=structuredClone(state.document),lockedPast=state.history.past.length,lockedFuture=state.history.future.length;
  assert.throws(()=>execute(state,{type:'hierarchy.wrap'}),/locked/i);
  assert.deepEqual(state.document,beforeLocked);assert.equal(state.history.past.length,lockedPast);assert.equal(state.history.future.length,lockedFuture);
});

test('palette insertion cannot mutate a locked container and bubbles after its locked subtree',()=>{
  const state=createEditorState(createDocument());
  let page=activePage(state);
  const rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});
  const lockedSectionId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:lockedSectionId}});
  const headingId=state.selection.primaryId;
  execute(state,{type:'element.lock.set',payload:{nodeId:lockedSectionId,locked:true}});

  const before=structuredClone(state.document);
  assert.deepEqual(resolveElementInsertion(activePage(state),lockedSectionId,NODE_TYPES.TEXT),{parentId:rootId,index:1});
  assert.deepEqual(resolveElementInsertion(activePage(state),headingId,NODE_TYPES.TEXT),{parentId:rootId,index:1});
  assert.throws(()=>execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:lockedSectionId}}),/locked node/);
  assert.deepEqual(state.document,before,'a direct command cannot bypass the locked destination');

  const insertion=resolveElementInsertion(activePage(state),lockedSectionId,NODE_TYPES.TEXT);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,...insertion}});
  page=activePage(state);
  const insertedId=state.selection.primaryId;
  assert.deepEqual(page.nodes[rootId].children,[lockedSectionId,insertedId]);
  assert.deepEqual(page.nodes[lockedSectionId].children,[headingId]);
  execute(state,{type:'history.undo'});
  assert.deepEqual(state.document,before,'undo removes only the unlocked sibling insertion');
});

function lockedParentFixture({groupChildren=false}={}){
  const state=createEditorState(createDocument());
  const rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});
  const lockedParentId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:lockedParentId}});
  const firstChildId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:lockedParentId}});
  const secondChildId=state.selection.primaryId;
  let groupId=null;
  if(groupChildren){
    execute(state,{type:'hierarchy.group',payload:{nodeIds:[firstChildId,secondChildId]}});
    groupId=state.selection.primaryId;
  }
  execute(state,{type:'element.lock.set',payload:{nodeId:lockedParentId,locked:true}});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.BUTTON,parentId:rootId}});
  return {state,rootId,lockedParentId,firstChildId,secondChildId,groupId,externalId:state.selection.primaryId};
}

test('all hierarchy commands preserve a locked parent child list',()=>{
  const cases=[
    ['delete a child',(f)=>({type:'element.delete',payload:{nodeId:f.firstChildId}})],
    ['reparent a child out',(f)=>({type:'hierarchy.reparent',payload:{nodeId:f.firstChildId,parentId:f.rootId}})],
    ['reorder a child',(f)=>({type:'hierarchy.reorder',payload:{nodeId:f.firstChildId,index:1}})],
    ['reparent a new child in',(f)=>({type:'hierarchy.reparent',payload:{nodeId:f.externalId,parentId:f.lockedParentId}})],
    ['duplicate a child in',(f)=>({type:'element.duplicate',payload:{nodeId:f.externalId,parentId:f.lockedParentId}})],
    ['group children',(f)=>({type:'hierarchy.group',payload:{nodeIds:[f.firstChildId,f.secondChildId]}})],
    ['ungroup inside',(f)=>({type:'hierarchy.ungroup',payload:{nodeId:f.groupId}}),'groupChildren']
  ];

  for(const [label,actionFactory,option] of cases){
    const f=lockedParentFixture({groupChildren:option==='groupChildren'});
    const before=structuredClone(f.state.document);
    const historyBefore=f.state.history.past.length;
    assert.throws(()=>execute(f.state,actionFactory(f)),/locked/i,label);
    assert.deepEqual(f.state.document,before,`${label} must leave the Page Model untouched`);
    assert.equal(f.state.history.past.length,historyBefore,`${label} must not create an undo entry`);
  }
});

test('hierarchy reparent and reorder reject a locked source node atomically',()=>{
  for(const type of ['hierarchy.reparent','hierarchy.reorder']){
    const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
    execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const targetParentId=state.selection.primaryId;
    execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});const lockedNodeId=state.selection.primaryId;
    execute(state,{type:'element.lock.set',payload:{nodeId:lockedNodeId,locked:true}});
    const before=structuredClone(state.document),historyBefore=state.history.past.length;
    const payload=type==='hierarchy.reparent'?{nodeId:lockedNodeId,parentId:targetParentId}:{nodeId:lockedNodeId,index:0};
    assert.throws(()=>execute(state,{type,payload}),/locked/i,`${type} cannot move a locked source`);
    assert.deepEqual(state.document,before,`${type} rejection must preserve the Page Model`);
    assert.equal(state.history.past.length,historyBefore,`${type} rejection must not add history`);
  }
});

test('a locked ancestor protects nested descendants from mutation and hierarchy escape',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const lockedAncestorId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:lockedAncestorId}});const innerId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:innerId}});const firstId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:innerId}});const secondId=state.selection.primaryId;
  execute(state,{type:'hierarchy.group',payload:{nodeIds:[firstId,secondId]}});const groupId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.BUTTON,parentId:rootId}});const externalId=state.selection.primaryId;
  execute(state,{type:'element.lock.set',payload:{nodeId:lockedAncestorId,locked:true}});

  const cases=[
    ['edit a nested descendant',()=>({type:'element.update',payload:{nodeId:firstId,patch:{name:'Bypass'}}})],
    ['change a nested descendant lock',()=>({type:'element.lock.set',payload:{nodeId:firstId,locked:true}})],
    ['change nested visibility',()=>({type:'element.visibility.set',payload:{nodeId:firstId,device:'desktop',visible:false}})],
    ['delete a nested descendant',()=>({type:'element.delete',payload:{nodeId:firstId}})],
    ['reparent a nested descendant out',()=>({type:'hierarchy.reparent',payload:{nodeId:firstId,parentId:rootId}})],
    ['reorder a nested descendant',()=>({type:'hierarchy.reorder',payload:{nodeId:firstId,index:1}})],
    ['add beneath an unlocked nested container',()=>({type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:innerId}})],
    ['reparent into an unlocked nested container',()=>({type:'hierarchy.reparent',payload:{nodeId:externalId,parentId:innerId}})],
    ['duplicate into an unlocked nested container',()=>({type:'element.duplicate',payload:{nodeId:externalId,parentId:innerId}})],
    ['group nested descendants',()=>({type:'hierarchy.group',payload:{nodeIds:[firstId,secondId]}})],
    ['ungroup a nested group',()=>({type:'hierarchy.ungroup',payload:{nodeId:groupId}})]
  ];

  for(const [label,actionFactory] of cases){
    const before=structuredClone(state.document),historyBefore=state.history.past.length;
    assert.throws(()=>execute(state,actionFactory()),/locked/i,label);
    assert.deepEqual(state.document,before,`${label} must preserve the Page Model`);
    assert.equal(state.history.past.length,historyBefore,`${label} must not add an undo entry`);
  }

  const insertion=resolveElementInsertion(activePage(state),firstId,NODE_TYPES.TEXT);
  assert.deepEqual(insertion,{parentId:rootId,index:1},'palette insertion beside a descendant must bubble after the entire locked subtree');
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,...insertion}});
  const insertedId=state.selection.primaryId;
  assert.deepEqual(activePage(state).nodes[lockedAncestorId].children,[innerId],'safe palette insertion leaves the locked ancestor subtree unchanged');
  assert.deepEqual(activePage(state).nodes[rootId].children,[lockedAncestorId,insertedId,externalId],'safe palette insertion stays adjacent to the locked subtree');
});


// A lock protects the stored layer from indirect destructive mutations, not
// just direct field controls. Every rejected action must preserve future as
// well as past history, because otherwise an attempted edit could lose Redo.
function assertUnchangedByLock(state, run){
  const before=structuredClone({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence});
  assert.throws(run,/locked/i);
  assert.deepEqual({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence},before);
}
function add(state,type,parentId){
  execute(state,{type:'element.add',payload:{type,parentId,authored:true}});
  return state.selection.primaryId;
}
function lock(state,nodeId,locked=true){execute(state,{type:'element.lock.set',payload:{nodeId,locked}})}

test('locked descendants cannot be indirectly deleted or duplicated; batch and redo remain atomic',()=>{
  const state=createEditorState(createDocument()),root=activePage(state).rootId;
  const sibling=add(state,'text',root),container=add(state,'section',root),nested=add(state,'container',container);
  const locked=add(state,'text',nested);
  lock(state,locked);
  const temporary=add(state,'text',root);
  execute(state,{type:'history.undo'});
  assert.equal(containsLockedNode(activePage(state),container),true);
  assert.equal(containsLockedNode(activePage(state),nested),true);
  assert.equal(containsLockedNode(activePage(state),locked),true);
  assert.equal(containsLockedNode(activePage(state),sibling),false);
  assert.equal(containsLockedNode(activePage(state),temporary),false);
  assert.equal(state.history.future.length,1);
  for(const type of ['element.delete','element.duplicate']){
    assertUnchangedByLock(state,()=>execute(state,{type,payload:{nodeId:container}}));
    assertUnchangedByLock(state,()=>execute(state,{type,payload:{nodeId:nested}}));
  }
  assertUnchangedByLock(state,()=>executeBatch(state,[{type:'element.delete',payload:{nodeId:sibling}},{type:'element.delete',payload:{nodeId:container}}],{atomic:true}));
  execute(state,{type:'history.redo'});
  assert.ok(activePage(state).nodes[temporary]);
  // The explicitly unlocked subtree follows ordinary duplicate/delete history.
  lock(state,locked,false);
  assert.equal(containsLockedNode(activePage(state),container),false);
  const unlocked=structuredClone(state.document);
  execute(state,{type:'element.duplicate',payload:{nodeId:container}});
  const copy=state.selection.primaryId;
  assert.notEqual(copy,container);
  execute(state,{type:'history.undo'});
  assert.deepEqual(state.document,unlocked);
  execute(state,{type:'history.redo'});
  assert.ok(activePage(state).nodes[copy]);
  execute(state,{type:'element.delete',payload:{nodeId:container}});
  assert.equal(activePage(state).nodes[locked],undefined);
  execute(state,{type:'history.undo'});
  assert.equal(activePage(state).nodes[locked].locked,false);
});

test('removing an action target cannot silently rewrite a locked source or its locked ancestor subtree',()=>{
  for(const lockAncestor of [false,true]){
    const state=createEditorState(createDocument()),root=activePage(state).rootId;
    const sourceParent=add(state,'section',root),source=add(state,'button',sourceParent);
    const targetParent=add(state,'section',root),target=add(state,'text',targetParent);
    const action={schemaVersion:1,event:'click',action:'scroll-to',targetId:target};
    execute(state,{type:'element.update',payload:{nodeId:source,patch:{interactions:[action]}}});
    lock(state,lockAncestor?sourceParent:source);
    assertUnchangedByLock(state,()=>execute(state,{type:'element.delete',payload:{nodeId:targetParent}}));
    assert.deepEqual(activePage(state).nodes[source].interactions,[action]);
    lock(state,lockAncestor?sourceParent:source,false);
    const before=structuredClone(state.document);
    execute(state,{type:'element.delete',payload:{nodeId:targetParent}});
    assert.deepEqual(activePage(state).nodes[source].interactions,[]);
    execute(state,{type:'history.undo'});
    assert.deepEqual(state.document,before);
    execute(state,{type:'history.redo'});
    assert.equal(activePage(state).nodes[target],undefined);
  }
});

test('ungroup preserves locked action sources and cleans unlocked references to the removed group wrapper',()=>{
  const state=createEditorState(createDocument()),root=activePage(state).rootId;
  const first=add(state,'section',root),second=add(state,'text',root);
  execute(state,{type:'hierarchy.group',payload:{nodeIds:[first,second]}});
  const group=state.selection.primaryId,source=add(state,'button',root);
  const action={schemaVersion:1,event:'focus',action:'scroll-to',targetId:group};
  execute(state,{type:'element.update',payload:{nodeId:source,patch:{interactions:[action]}}});
  lock(state,source);
  assertUnchangedByLock(state,()=>execute(state,{type:'hierarchy.ungroup',payload:{nodeId:group}}));
  lock(state,source,false);
  const before=structuredClone(state.document);
  execute(state,{type:'hierarchy.ungroup',payload:{nodeId:group}});
  assert.equal(activePage(state).nodes[group],undefined);
  assert.deepEqual(activePage(state).nodes[root].children,[first,second,source]);
  assert.deepEqual(activePage(state).nodes[source].interactions,[]);
  execute(state,{type:'history.undo'});
  assert.deepEqual(state.document,before);
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[group],undefined);
});

test('moving an unlocked ancestor preserves the locked descendant record; direct lock toggles still work',()=>{
  const state=createEditorState(createDocument()),root=activePage(state).rootId;
  const moving=add(state,'section',root),leaf=add(state,'text',moving),target=add(state,'section',root);
  lock(state,leaf);
  const before=structuredClone(activePage(state).nodes[leaf]);
  execute(state,{type:'hierarchy.reparent',payload:{nodeId:moving,parentId:target}});
  assert.deepEqual(activePage(state).nodes[leaf],before);
  lock(state,leaf,false);
  assert.equal(activePage(state).nodes[leaf].locked,false);
  lock(state,root);
  assertUnchangedByLock(state,()=>execute(state,{type:'element.lock.set',payload:{nodeId:leaf,locked:true}}));
  assert.equal(resolveElementInsertion(activePage(state),leaf,'text'),null);
  lock(state,root,false);
  assert.equal(activePage(state).nodes[root].locked,false);
});

test('authored service Forms accept contextual fields only; generic insertion is a sibling and old child recovery is atomic',()=>{
 const state=createEditorState(createDocument()),root=activePage(state).rootId;
 const form=add(state,NODE_TYPES.FORM,root),legacyChild=add(state,NODE_TYPES.TEXT,root);
 const page=activePage(state);
 // Legacy non-service Form remains a real generic container.
 const legacyPage=structuredClone(page);legacyPage.nodes[form].metadata={};
 assert.equal(resolveElementInsertion(legacyPage,form,NODE_TYPES.ACCORDION).parentId,form);
 // Simulate an existing old saved Page Model link, never a new command.
 page.nodes[form].props={...page.nodes[form].props,formId:'11111111-1111-4111-8111-111111111111',formBindingVersion:1};
 page.nodes[root].children=page.nodes[root].children.filter(id=>id!==legacyChild);page.nodes[form].children=[legacyChild];page.nodes[legacyChild].parentId=form;
 const historic=structuredClone(state.document),past=state.history.past.length;
 assert.deepEqual(resolveElementInsertion(page,form,NODE_TYPES.ACCORDION),{parentId:root,index:1});
 assert.throws(()=>execute(state,{type:'element.add',payload:{type:NODE_TYPES.ACCORDION,parentId:form,authored:true}}),/Invalid parent/i);
 assert.deepEqual(state.document,historic);assert.equal(state.history.past.length,past);
 assert.throws(()=>execute(state,{type:'element.duplicate',payload:{nodeId:form}}),/oldalelemek/);
 assert.deepEqual(state.document,historic);
 activePage(state).nodes[legacyChild].locked=true;const locked=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'hierarchy.extract-form-children',payload:{nodeId:form}}),/locked node/i);assert.deepEqual(state.document,locked);assert.equal(state.history.past.length,past);
 activePage(state).nodes[legacyChild].locked=historic.pages[page.id].nodes[legacyChild].locked;
 execute(state,{type:'hierarchy.extract-form-children',payload:{nodeId:form}});
 assert.deepEqual(activePage(state).nodes[form].children,[]);
 assert.deepEqual(activePage(state).nodes[root].children,[form,legacyChild]);assert.equal(activePage(state).nodes[legacyChild].parentId,root);
 assert.deepEqual(activePage(state).nodes[legacyChild].props,historic.pages[page.id].nodes[legacyChild].props);
 assert.equal(activePage(state).nodes[form].props.formId,historic.pages[page.id].nodes[form].props.formId);
 assert.equal(state.history.past.length,past+1);
 execute(state,{type:'history.undo'});assert.deepEqual(state.document,historic);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[form].children,[]);
 assert.throws(()=>execute(state,{type:'hierarchy.reparent',payload:{nodeId:legacyChild,parentId:form,index:0}}),/Invalid reparent target/);
 // Recoverable ancestry remains draggable/reparentable out of a service Form.
 execute(state,{type:'history.undo'});execute(state,{type:'hierarchy.reparent',payload:{nodeId:legacyChild,parentId:root,index:1}});
 assert.deepEqual(activePage(state).nodes[form].children,[]);
});
