import assert from 'node:assert/strict';
import test from 'node:test';
import {createEditorState} from '../public/editor-v2/core/state.js';
import {execute} from '../public/editor-v2/core/commands.js';
import {validateDraftStructure,validatePublishDocument} from '../src/core/editor-validation.ts';
const cell=(text,attrs={})=>({header:false,children:[{type:'text',text,marks:[]}],...attrs});
const table=(...rows)=>({type:'table',rows:rows.map(cells=>({cells}))});
const doc=(...blocks)=>({schemaVersion:1,type:'richtext-document',blocks});
test('Server draft and publication validate native Rich Text table geometry without rewriting legacy content',()=>{
  const state=createEditorState();execute(state,{type:'element.add',payload:{type:'richtext'}});
  const pageId=state.document.activePageId,node=state.document.pages[pageId].nodes[state.selection.primaryId];
  const check=(model,expected)=>{node.props.richText=model;const before=structuredClone(state.document);assert.equal(validateDraftStructure(state.document,pageId),expected);assert.equal(validatePublishDocument(state.document,pageId),expected);assert.deepEqual(state.document,before)};
  check(doc(table([cell('A'),cell('B')],[cell('C'),cell('D')])),null);
  check(doc(table([cell('A',{rowSpan:2,colSpan:2})],[])),null);
  check(doc({type:'paragraph',children:[{type:'text',text:'recoverable old link',marks:[],link:{href:'javascript:old'}}]}),null);
  for(const invalid of [table([cell('A',{colSpan:'2'})]),table([cell('A',{rowSpan:2})]),table([cell('A'),cell('B')],[cell('C')]),table([cell('A'),cell('B',{rowSpan:2})],[cell('C',{colSpan:2})]),table([cell('A',{colSpan:25})]),table([null]),table([])])check(doc(invalid),'INVALID_RICH_TEXT_TABLE');
  const large=width=>table([cell('X',{colSpan:width,rowSpan:100})],...Array.from({length:99},()=>[]));
  check(doc(large(24),large(24),large(2)),null);check(doc(large(24),large(24),large(3)),'INVALID_RICH_TEXT_TABLE');
});
