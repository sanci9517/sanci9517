import assert from 'node:assert/strict';
import test from 'node:test';
import { createDocument, createNode, createPage } from '../core/schema.js';
import { createEditorState, activePage, markSaved, selectedNodes, setSelection, HISTORY_LIMIT } from '../core/state.js';
import { commands, execute, executeBatch, executeCoalesced, beginTransaction, commitTransaction, rollbackTransaction, MAX_BATCH_ACTIONS } from '../core/commands.js';
import { assertValidEditorDocument } from '../core/validation.js';
import { MAX_PAGE_NODE_COUNT, MAX_PAGE_HIERARCHY_DEPTH } from '../core/hierarchy-limits.js';
import {normalizeOpenGraphMetadata} from '../core/seo-metadata.js';

const snapshot=state=>structuredClone({document:state.document,selection:state.selection,history:state.history,persistence:state.persistence});
function unchanged(state,fn,pattern){
  const before=snapshot(state);assert.throws(fn,pattern);assert.deepEqual(snapshot(state),before);assert.equal(state.runtime.activeCommand,null);
}
function add(state,type='text',parentId=activePage(state).rootId){
  execute(state,{type:'element.add',payload:{type,parentId,props:type==='text'?{text:'Start'}:{}}});return state.selection.primaryId;
}
const edit=(state,nodeId,content)=>execute(state,{type:'element.content.set',payload:{nodeId,content}});
const typing=(state,nodeId,content)=>executeCoalesced(state,{type:'element.content.set',payload:{nodeId,content}},'typing',{interval:60000});
const undo=state=>execute(state,{type:'history.undo'}),redo=state=>execute(state,{type:'history.redo'});

test('registry rejects inherited or malformed commands and unsafe patches without changing redo or state',()=>{
  const state=createEditorState(),id=add(state);edit(state,id,'Edited');undo(state);
  for(const type of ['__proto__','constructor','toString','valueOf','hasOwnProperty','not.registered']){
    assert.equal(commands[type],undefined);unchanged(state,()=>execute(state,{type}),/Unknown command/);
  }
  for(const action of [Object.create({type:'selection.clear'}),{type:'selection.set',payload:'bad'},{type:'selection.set',payload:{ids:null}},{type:'element.update',payload:{nodeId:id,patch:JSON.parse('{"__proto__":{"locked":true}}')}},{type:'element.update',payload:{nodeId:id,patch:{constructor:{}}}}]){
    unchanged(state,()=>execute(state,action),/Invalid/);
  }
  assert.equal(Object.getPrototypeOf(activePage(state).nodes[id]),Object.prototype);
  redo(state);assert.equal(activePage(state).nodes[id].props.text,'Edited');
});

test('selection never resolves inherited IDs or non-string objects as model nodes',()=>{
  const state=createEditorState(),id=add(state),before=structuredClone(state.document);
  execute(state,{type:'selection.set',payload:{ids:['constructor','toString',id,id,{},42],primaryId:'constructor'}});
  assert.deepEqual(state.selection,{ids:[id],primaryId:id});assert.deepEqual(selectedNodes(state).map(node=>node.id),[id]);
  setSelection(state,null);assert.deepEqual(state.selection,{ids:[],primaryId:null});assert.deepEqual(state.document,before);
});

test('failed mutation after partially editing a model rolls back an exact snapshot and redo branch',()=>{
  const state=createEditorState(),parent=add(state,'section'),first=add(state,'text',parent),second=add(state,'text',parent);
  execute(state,{type:'responsive.set',payload:{nodeId:parent,device:'desktop',patch:{display:'flex'}}});
  execute(state,{type:'element.lock.set',payload:{nodeId:second,locked:true}});edit(state,first,'Future');undo(state);
  state.persistence.error='Previous failure';state.persistence.conflict={code:'TEST'};
  unchanged(state,()=>execute(state,{type:'layout.children.auto',payload:{nodeId:parent,device:'desktop'}}),/locked/);
  redo(state);assert.equal(activePage(state).nodes[first].props.text,'Future');
});

test('manual rollback restores persistence, selection and both stacks; nested and history operations fail before writes',()=>{
  const state=createEditorState(),id=add(state);edit(state,id,'Future');undo(state);markSaved(state,7);
  state.persistence.error='Previous error';state.persistence.recovery={kind:'network'};
  const before=snapshot(state);beginTransaction(state,'Manual');edit(state,id,'Staged');
  assert.equal(state.persistence.dirty,true);assert.equal(state.history.future.length,1);
  for(const fn of [()=>undo(state),()=>redo(state),()=>beginTransaction(state),()=>executeBatch(state,[]),()=>markSaved(state,8)])unchanged(state,fn,/transaction/i);
  unchanged(state,()=>execute(state,{type:'style.set',payload:{nodeId:'missing',patch:{color:'red'}}}),/Node not found/);
  rollbackTransaction(state);assert.deepEqual(snapshot(state),before);redo(state);assert.equal(activePage(state).nodes[id].props.text,'Future');
});

test('invalid transaction commit preserves its checkpoint and can be rolled back without corrupting redo history',()=>{
  const state=createEditorState(),id=add(state);edit(state,id,'Future');undo(state);markSaved(state,19);
  state.persistence.error='Previous error';state.persistence.conflict={code:'TEST'};
  const before=snapshot(state);beginTransaction(state,'Invalid staged tree');edit(state,id,'Staged');
  activePage(state).nodes[activePage(state).rootId].children.push('missing-child');
  const invalid=snapshot(state);
  assert.throws(()=>commitTransaction(state),/child|node|hierarchy/i);
  assert.deepEqual(snapshot(state),invalid,'failed commit must leave the transaction available for explicit recovery');
  assert.ok(state.history.transaction);
  rollbackTransaction(state);
  assert.deepEqual(snapshot(state),before,'rollback must restore the exact document, selection, persistence state and redo branch');
  redo(state);assert.equal(activePage(state).nodes[id].props.text,'Future');
});

test('atomic batch rejects undo as middle step without losing pre-existing history; non-atomic keeps exactly the successful prefix',()=>{
  const state=createEditorState(),id=add(state);edit(state,id,'Future');undo(state);markSaved(state,11);
  const actions=[{type:'element.content.set',payload:{nodeId:id,content:'Prefix'}},{type:'history.undo'},{type:'element.content.set',payload:{nodeId:id,content:'Never'}}];
  unchanged(state,()=>executeBatch(state,actions),/active transaction/);
  const length=state.history.past.length;assert.throws(()=>executeBatch(state,actions,{atomic:false}),/active transaction/);
  assert.equal(activePage(state).nodes[id].props.text,'Prefix');assert.equal(state.history.past.length,length+1);assert.equal(state.history.future.length,0);
  assert.equal(state.history.past.at(-1).action.actions.length,1);undo(state);assert.equal(activePage(state).nodes[id].props.text,'Start');assert.equal(state.persistence.dirty,false);
  redo(state);assert.equal(activePage(state).nodes[id].props.text,'Prefix');assert.equal(state.persistence.dirty,true);
});

test('oversize batch rejection is pre-mutation; selection-only and empty transactions leave history/persistence unchanged',()=>{
  const state=createEditorState(),id=add(state);edit(state,id,'Future');undo(state);
  const action={type:'selection.clear'};
  unchanged(state,()=>executeBatch(state,Array(MAX_BATCH_ACTIONS+1).fill(action)),/Maximum batch action count/);
  unchanged(state,()=>executeBatch(state,[],{atomic:'yes'}),/Invalid atomic/);
  const before=snapshot(state);executeBatch(state,[action]);assert.deepEqual(state.history,before.history);assert.deepEqual(state.persistence,before.persistence);assert.deepEqual(state.selection,{ids:[],primaryId:null});
  beginTransaction(state);commitTransaction(state);assert.deepEqual(state.history,before.history);
});

test('coalescing does not evict unrelated history and preserves entire original burst at limit one or two',()=>{
  for(const limit of [1,2]){
    const state=createEditorState(),id=add(state);state.history.limit=limit;
    typing(state,id,'A');typing(state,id,'AB');typing(state,id,'ABC');
    assert.equal(state.history.past.length,limit);undo(state);assert.equal(activePage(state).nodes[id].props.text,'Start');redo(state);assert.equal(activePage(state).nodes[id].props.text,'ABC');
    if(limit===2){undo(state);undo(state);assert.equal(activePage(state).nodes[id],undefined)}
  }
});

test('history checkpoint is local identity, not server revision; typing splits at save, undo and redo',()=>{
  const state=createEditorState(),id=add(state);typing(state,id,'A');markSaved(state,33);
  const savedPosition=state.history.position,savedLength=state.history.past.length;
  assert.equal(state.persistence.dirty,false);typing(state,id,'AB');typing(state,id,'ABC');
  assert.equal(state.history.past.length,savedLength+1);assert.equal(state.persistence.lastSavedRevision,33);
  undo(state);assert.equal(activePage(state).nodes[id].props.text,'A');assert.equal(state.history.position,savedPosition);assert.equal(state.persistence.dirty,false);
  redo(state);assert.equal(state.persistence.dirty,true);typing(state,id,'ABCD');assert.equal(state.history.past.length,savedLength+2);
  undo(state);assert.equal(activePage(state).nodes[id].props.text,'ABC');undo(state);assert.equal(state.persistence.dirty,false);
  typing(state,id,'New branch');assert.equal(state.history.future.length,0);assert.equal(state.persistence.dirty,true);
});

test('in-flight save checkpoint stays separately undoable, and unknown external revision remains conservatively dirty',()=>{
  const state=createEditorState(),id=add(state);typing(state,id,'Submitted');const submitted=state.history.position;
  state.persistence.saving=true;typing(state,id,'Later');markSaved(state,4,{historyPosition:submitted});
  assert.equal(state.persistence.dirty,true);undo(state);assert.equal(activePage(state).nodes[id].props.text,'Submitted');assert.equal(state.persistence.dirty,false);
  redo(state);assert.equal(state.persistence.dirty,true);state.persistence.lastSavedRevision=5;undo(state);assert.equal(state.persistence.dirty,true,'directly advanced server version must never make unknown model clean');
  assert.equal(state.persistence.lastSavedRevision,5);unchanged(state,()=>markSaved(state,6,{historyPosition:999999}),/Invalid saved history position/);
});

test('repairable persisted content supports selection and exact undo/redo of a strict repair',()=>{
  const document=createDocument(),page=document.pages[document.activePageId];
  const cta=createNode('button',{parentId:page.rootId,metadata:{contentVersion:1},props:{text:'Tovább',href:{toString:null}}});page.nodes[cta.id]=cta;page.nodes[page.rootId].children.push(cta.id);
  const state=createEditorState(document,{allowInvalidAuthoredContent:true});execute(state,{type:'selection.set',payload:{ids:[cta.id]}});
  const original=structuredClone(state.document);execute(state,{type:'content.properties.set',payload:{nodeId:cta.id,patch:{href:'/p/fixed'}}});
  assertValidEditorDocument(state.document);undo(state);assert.deepEqual(state.document,original);assert.equal(state.selection.primaryId,cta.id);assert.equal(state.persistence.dirty,false);
  redo(state);assertValidEditorDocument(state.document);assert.equal(state.persistence.dirty,true);
  // A structurally corrupt history snapshot still fails before either stack moves.
  state.history.past.at(-1).before.pages[page.id].rootId='missing';unchanged(state,()=>undo(state),/root|Active/i);
});

test('explicit local draft restore is strict, same-site/page, one Undo entry and never changes CAS token',()=>{
  const doc=createDocument();doc.siteId='site-one';doc.revision=7;doc.pages[doc.activePageId].revision=7;
  const state=createEditorState(doc),base=snapshot(state);const recovery=createEditorState(doc);const id=add(recovery);edit(recovery,id,'Recovered');
  for(const bad of [{...recovery.document,siteId:'other-site'},{...recovery.document,activePageId:'other-page'},{...recovery.document,schemaVersion:987}])unchanged(state,()=>execute(state,{type:'document.recover-local',payload:{document:bad}}),/recovery|schema/i);
  const extra=structuredClone(recovery.document);extra.pages.another=structuredClone(extra.pages[extra.activePageId]);unchanged(state,()=>execute(state,{type:'document.recover-local',payload:{document:extra}}),/recovery/);
  execute(state,{type:'document.recover-local',payload:{document:recovery.document}});assert.equal(state.document.revision,8);assert.equal(state.persistence.lastSavedRevision,7);assert.equal(state.persistence.dirty,true);assert.equal(state.history.past.length,1);
  recovery.document.pages[doc.activePageId].nodes[id].props.text='Changed externally';assert.equal(activePage(state).nodes[id].props.text,'Recovered');
  undo(state);assert.deepEqual(state.document,base.document);assert.equal(state.persistence.dirty,false);redo(state);assert.equal(activePage(state).nodes[id].props.text,'Recovered');assert.equal(state.persistence.dirty,true);
});

test('history stays bounded with a full-width/depth valid document, rejects one more node atomically and round-trips',()=>{
  const doc=createDocument(),page=doc.pages[doc.activePageId];let parent=page.nodes[page.rootId];
  for(let i=1;i<=MAX_PAGE_HIERARCHY_DEPTH;i++){const node=createNode('container',{id:`deep_${i}`,parentId:parent.id});parent.children.push(node.id);page.nodes[node.id]=node;parent=node;}
  // Reach exactly the permitted page node limit without creating a deeper node.
  const target=page.nodes.deep_1;
  for(let i=MAX_PAGE_HIERARCHY_DEPTH+1;i<MAX_PAGE_NODE_COUNT;i++){const node=createNode('text',{id:`wide_${i}`,parentId:target.id,props:{text:`Item ${i}`}});target.children.push(node.id);page.nodes[node.id]=node;}
  const state=createEditorState(doc);state.history.limit=3;const lastId=`wide_${MAX_PAGE_NODE_COUNT-1}`;
  for(let i=0;i<5;i++)edit(state,lastId,`Edition ${i}`);
  assert.equal(state.history.past.length,3);unchanged(state,()=>add(state,'text'),/maximum page node count/i);
  const final=structuredClone(state.document);for(let i=0;i<3;i++)undo(state);assert.equal(state.history.future.length,3);
  assert.equal(activePage(state).nodes[lastId].props.text,'Edition 1');for(let i=0;i<3;i++)redo(state);assert.deepEqual(state.document,final);
  assertValidEditorDocument(state.document);
  const small=createEditorState();const id=add(small);for(let i=0;i<HISTORY_LIMIT+10;i++)edit(small,id,String(i));assert.equal(small.history.past.length,HISTORY_LIMIT);
});

test('Open Graph page metadata is bounded, normalized and rejects unsafe values',()=>{
 assert.deepEqual(normalizeOpenGraphMetadata({title:'  Megosztás  ',description:'  Leírás  '}),{title:'Megosztás',description:'Leírás'});
 assert.deepEqual(normalizeOpenGraphMetadata({title:'',description:''}),{});
 for(const value of [null,[],{title:4},{title:'x'.repeat(121)},{description:'x'.repeat(301)},{description:'ok\u0000bad'}])assert.throws(()=>normalizeOpenGraphMetadata(value));
});

test('page Open Graph edits use one Page Model command, save-dirty tracking and Undo/Redo',()=>{
 const document=createDocument(createPage({id:'seo-page'}));document.siteId='site-a';
 const state=createEditorState(document),initial=structuredClone(activePage(state).metadata.openGraph);
 execute(state,{type:'page.open-graph.set',payload:{value:{title:'Saját megosztási cím',description:'Rövid megosztási leírás'}}});
 assert.deepEqual(activePage(state).metadata.openGraph,{title:'Saját megosztási cím',description:'Rövid megosztási leírás'});
 assert.equal(state.persistence.dirty,true);
 undo(state);assert.deepEqual(activePage(state).metadata.openGraph,initial);
 redo(state);assert.deepEqual(activePage(state).metadata.openGraph,{title:'Saját megosztási cím',description:'Rövid megosztási leírás'});
 assert.throws(()=>execute(state,{type:'page.open-graph.set',payload:{value:{title:'x'.repeat(121)}}}));
 assert.equal(activePage(state).metadata.openGraph.title,'Saját megosztási cím');
});

test('page transition is a typed page command with Undo/Redo and no invalid state',()=>{
 const state=createEditorState();execute(state,{type:'page.view-transition.set',payload:{value:'nav-fade'}});
 assert.equal(activePage(state).metadata.viewTransition,'nav-fade');
 undo(state);assert.equal(activePage(state).metadata.viewTransition,undefined);redo(state);assert.equal(activePage(state).metadata.viewTransition,'nav-fade');
 assert.throws(()=>execute(state,{type:'page.view-transition.set',payload:{value:'custom-css'}}));assert.equal(activePage(state).metadata.viewTransition,'nav-fade');
});

test('container responsive mixed batch edits are atomic, preserve unrelated values, lock fence and one Undo',()=>{
 const state=createEditorState(),root=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'grid',parentId:root}});const a=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'container',parentId:root}});const b=state.selection.primaryId;
 execute(state,{type:'container.responsive.set',payload:{nodeId:a,value:{version:1,measure:true,threshold:480,mode:'grid2'}}});
 execute(state,{type:'container.responsive.set',payload:{nodeId:b,value:{version:1,measure:false,threshold:800,mode:'stack'}}});
 const before=structuredClone(state.document);
 execute(state,{type:'container.responsive.batch',payload:{nodeIds:[a,b],patch:{threshold:640}}});
 assert.deepEqual(activePage(state).nodes[a].metadata.containerResponsive,{version:1,measure:true,threshold:640,mode:'grid2'});
 assert.deepEqual(activePage(state).nodes[b].metadata.containerResponsive,{version:1,measure:false,threshold:640,mode:'stack'});
 undo(state);assert.deepEqual(state.document,before);redo(state);
 const successful=structuredClone(state.document);for(const payload of [{nodeIds:[a,b],patch:{mode:'unsafe'}},{nodeIds:[a,a],patch:{mode:'none'}},{nodeIds:[a,'missing'],patch:{mode:'none'}}]){
 assert.throws(()=>execute(state,{type:'container.responsive.batch',payload}));assert.deepEqual(state.document,successful);
 }
 execute(state,{type:'element.lock.set',payload:{nodeId:b,locked:true}});const locked=structuredClone(state.document);
 assert.throws(()=>execute(state,{type:'container.responsive.batch',payload:{nodeIds:[a,b],patch:{mode:'none'}}}));assert.deepEqual(state.document,locked);
});
