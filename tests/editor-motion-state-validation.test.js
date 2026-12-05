import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditorState} from '../public/editor-v2/core/state.js';
import {execute} from '../public/editor-v2/core/commands.js';
import {defaultMotionKeyframes} from '../public/editor-v2/core/motion-keyframes.js';
import {validateDraftStructure,validatePublishDocument} from '../src/core/editor-validation.ts';
test('typed motion and state metadata are validated at both draft and publication boundaries',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:defaultMotionKeyframes()}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId];
  edit(node,doc.pages[id]);
  const before=structuredClone(doc);
  assert.equal(validateDraftStructure(doc,id),expected);
  assert.equal(validatePublishDocument(doc,id),expected);
  assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 check(node=>node.metadata.motionKeyframes.desktop.frames.at(-1).scale=1.1,'INVALID_MOTION_KEYFRAMES');
 check(node=>node.metadata.motionKeyframes.desktop.frames[0].x='0;display:none','INVALID_MOTION_KEYFRAMES');
 check(node=>{node.metadata.stateVersion=1;node.states={hover:{desktop:{color:'red;display:none'}}}},'INVALID_EDITOR_CONTENT');
 check(node=>{node.metadata.stateVersion=1;node.states={expanded:{desktop:{width:'0px'}}}},'INVALID_EDITOR_CONTENT');
});
