import test from 'node:test';
import assert from 'node:assert/strict';
import {AUTHORED_ONLY_CONTENT_TYPES,getPublicationContentIssue} from '../core/authored-content.js?v=20261203-integrations-tiktok-player-v1';
import {getElementCapability,hasPublicNodeCapability} from '../core/capability-matrix.js?v=20261202-persistent-components-v1';
import {createDocument,canContain} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {activePage,createEditorState} from '../core/state.js?v=20261202-persistent-components-v1';
import {execute} from '../core/commands.js?v=20261202-persistent-components-v1';
import {resolveElementInsertion} from '../core/element-insertion.js?v=20261202-editor-advanced-v1';
import {firstUnsupportedPublicationNode,unsupportedPublicationMessage} from '../core/publication-recovery.js?v=20261202-persistent-components-v1';
import {capabilityFixtureProps} from '../../../tests/browser/helpers/editor-capability-fixture.js';

test('each newly implemented authored widget is typed, validated, atomic and repairable',()=>{
 const state=createEditorState(createDocument());
 const rootId=activePage(state).rootId;
 assert.equal(AUTHORED_ONLY_CONTENT_TYPES.length,20);
 for(const type of AUTHORED_ONLY_CONTENT_TYPES){
  execute(state,{type:'element.add',payload:{type,parentId:rootId,props:capabilityFixtureProps(type)}});
  const page=activePage(state),node=page.nodes[state.selection.primaryId];
  assert.equal(getElementCapability(type).status,'PARTIAL',type);
  assert.equal(node.metadata.contentVersion,1,type);
  assert.equal(getPublicationContentIssue(node),null,type);
  assert.equal(hasPublicNodeCapability(node),true,type);
  assert.equal(canContain(node,'text'),false,type);
  assert.equal(resolveElementInsertion(page,node.id,'text').parentId,rootId,type);
  // A legacy placeholder can be opened in the draft; publication must not
  // silently upgrade it or discard its children.
  const legacy={...node,metadata:{}};
  assert.equal(hasPublicNodeCapability(legacy),false,type);
  const oldPage={...page,nodes:{...page.nodes,[node.id]:legacy}};
  const recovery=firstUnsupportedPublicationNode(oldPage);
  assert.equal(recovery.reason,'requires-authored',type);
  assert.match(unsupportedPublicationMessage(recovery),/Tartalom panelen/,type);
  const childBearing={...node,children:['persisted-child']};
  assert.equal(hasPublicNodeCapability(childBearing),false,type);
  const invalidPage={...page,nodes:{...page.nodes,[node.id]:childBearing}};
  const childRecovery=firstUnsupportedPublicationNode(invalidPage);
  assert.equal(childRecovery.reason,'children',type);
  assert.match(unsupportedPublicationMessage(childRecovery),/helyezd át a gyermekeket/,type);
 }
 assert.equal(firstUnsupportedPublicationNode(activePage(state)),null);
});
