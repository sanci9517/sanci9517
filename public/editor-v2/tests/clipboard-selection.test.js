import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState, activePage } from '../core/state.js';
import { execute } from '../core/commands.js';
import { NODE_TYPES } from '../core/schema.js';
import { createNodeClipboard, isNodeClipboardForPage } from '../core/node-clipboard.js';

function setup() {
  const state=createEditorState();
  const root=activePage(state).rootId;
  const add=(type,parentId=root,name)=>{execute(state,{type:'element.add',payload:{type,parentId,name}});return state.selection.primaryId};
  const first=add(NODE_TYPES.SECTION,root,'Első szakasz');
  const second=add(NODE_TYPES.SECTION,root,'Második szakasz');
  const button=add(NODE_TYPES.BUTTON,first,'Váltás');
  const tabs=add(NODE_TYPES.TABS,second,'Célfülek');
  const after=add(NODE_TYPES.TEXT,second,'Következő');
  execute(state,{type:'element.update',payload:{nodeId:tabs,patch:{props:{...activePage(state).nodes[tabs].props,items:[{title:'Első fül'}]}}}});
  execute(state,{type:'element.update',payload:{nodeId:button,patch:{metadata:{...activePage(state).nodes[button].metadata,contentVersion:1},props:{...activePage(state).nodes[button].props,href:''},interactions:[{schemaVersion:1,event:'click',action:'select-tab',targetId:tabs,itemIndex:0}]}}});
  return {state,root,first,second,button,tabs,after};
}

test('duplicate-selection inserts after each source in its original parent and remaps cross-root actions atomically',()=>{
  const {state,first,second,button,tabs,after}=setup();
  const before=structuredClone(state.document);
  const history=state.history.past.length;
  execute(state,{type:'selection.set',payload:{ids:[tabs,button],primaryId:button}});
  execute(state,{type:'element.duplicate-selection',payload:{nodeIds:[tabs,button]}});
  const page=activePage(state);
  const [copyButton,copyTabs]=state.selection.ids;
  assert.equal(state.selection.primaryId,copyButton);
  assert.notEqual(copyButton,button);
  assert.notEqual(copyTabs,tabs);
  assert.deepEqual(page.nodes[first].children,[button,copyButton]);
  assert.deepEqual(page.nodes[second].children,[tabs,copyTabs,after]);
  assert.equal(page.nodes[copyButton].interactions[0].targetId,copyTabs);
  assert.equal(page.nodes[button].interactions[0].targetId,tabs);
  assert.equal(state.history.past.length,history+1);
  assert.equal(state.history.past.at(-1).action.type,'element.duplicate-selection');
  execute(state,{type:'history.undo'});
  // History reselects the whole original range; the authored snapshot is restored.
  assert.deepEqual(activePage(state).nodes,before.pages[before.activePageId].nodes);
  assert.deepEqual(state.selection.ids,[tabs,button]);
  execute(state,{type:'history.redo'});
  assert.equal(activePage(state).nodes[copyButton].interactions[0].targetId,copyTabs);
});

test('duplicate-selection deduplicates selected descendants, preserves child labels, and is one-step undo',()=>{
  const {state,root,first,second,button,tabs}=setup();
  execute(state,{type:'element.duplicate-selection',payload:{nodeIds:[button,second,tabs,first]}});
  const page=activePage(state);
  const [newFirst,newSecond]=state.selection.ids;
  assert.deepEqual(page.nodes[root].children,[first,newFirst,second,newSecond]);
  const duplicateButton=page.nodes[page.nodes[newFirst].children[0]];
  const duplicateTabs=page.nodes[page.nodes[newSecond].children[0]];
  assert.equal(duplicateButton.name,page.nodes[button].name);
  assert.equal(duplicateButton.interactions[0].targetId,duplicateTabs.id);
  execute(state,{type:'history.undo'});
  assert.deepEqual(activePage(state).nodes[root].children,[first,second]);
});

test('duplicate-selection rejects missing nodes, a locked descendant, and mixed invalid selection without partial copies',()=>{
  const {state,root,first,second,button}=setup();
  execute(state,{type:'element.lock.set',payload:{nodeId:button,locked:true}});
  const before=structuredClone(state.document),history=state.history.past.length;
  for(const nodeIds of [[second,first],[second,'missing'],[root,second],[]]){
    assert.throws(()=>execute(state,{type:'element.duplicate-selection',payload:{nodeIds}}));
    assert.deepEqual(state.document,before);
    assert.equal(state.history.past.length,history);
  }
});

test('clipboard scope is exact even if a page ID collides with an unscoped document',()=>{
  const {state,first}=setup();state.document.siteId='same-site';const page=activePage(state);
  const unscoped=createNodeClipboard(page,[first]);
  assert.equal(isNodeClipboardForPage(unscoped,page.id),false,'the same page ID cannot authorize a clipboard when its source or target site is missing');
  assert.equal(isNodeClipboardForPage(unscoped,page.id,'same-site'),false,'a known target site cannot repair a missing source scope');
  assert.equal(isNodeClipboardForPage(unscoped,page.id,'different-site'),false);
  assert.throws(()=>createNodeClipboard(page,[first,'missing']),/hiányzó/);
  const scoped=createNodeClipboard(page,[first],{siteId:'same-site'});
  assert.ok(isNodeClipboardForPage(scoped,page.id,'same-site'));
  assert.equal(isNodeClipboardForPage(scoped,page.id),false);
  assert.equal(isNodeClipboardForPage(scoped,page.id,'different-site'),false);
  assert.equal(isNodeClipboardForPage(scoped,page.id,'same-site '),false,'tenant identity comparison never normalizes to another scope');
});
