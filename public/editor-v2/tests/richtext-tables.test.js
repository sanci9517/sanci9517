import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeRichText} from '../core/schema.js';
import {richTextTableGrid} from '../core/richtext-table-grid.js';
import {editRichTextTable,insertRichTextTable,richTextTableActionState,richTextTableCellFormat,richTextTableCellBookmarkCompatible} from '../core/richtext-table-operations.js';
import {richTextToPlainText} from '../core/richtext-engine.js';
import {createEditorState} from '../core/state.js';
import {execute} from '../core/commands.js';

const run=(text,marks=[])=>({type:'text',text,marks});
const cell=(text,attrs={})=>({header:false,children:[run(text)],...attrs});
const table=(...rows)=>({type:'table',rows:rows.map(cells=>({cells}))});
const doc=(...blocks)=>({schemaVersion:1,type:'richtext-document',blocks});
const textOf=cell=>cell.children.map(run=>run.text).join('');
const logicalMatrix=block=>richTextTableGrid(block.rows).grid.map((row,y)=>row.map((o,x)=>o.row===y&&o.column===x?textOf(o.cell):null));
const target=(rowIndex,cellIndex)=>({blockIndex:0,rowIndex,cellIndex});
const merged=doc(table([cell('A',{colSpan:2}),cell('B',{rowSpan:2})],[cell('C'),cell('D')]));
const legacy=doc(table([cell('A'),cell('B')],[cell('C'),cell('D')]));

test('Native Rich Text spans preserve geometry, legacy rectangular shape, fully-covered rows and logical TSV offsets',()=>{
  assert.deepEqual(normalizeRichText(legacy),legacy);
  assert.deepEqual(normalizeRichText(merged),merged);
  assert.deepEqual(logicalMatrix(merged.blocks[0]),[['A',null,'B'],['C','D',null]]);
  assert.equal(richTextToPlainText(merged),'A\t\tB\nC\tD\t');
  const covered=doc(table([cell('ALL',{rowSpan:3,colSpan:2})],[],[]));
  assert.deepEqual(normalizeRichText(covered),covered);
  assert.deepEqual(logicalMatrix(covered.blocks[0]),[['ALL',null],[null,null],[null,null]]);
  const unitSpan=doc(table([cell('A',{rowSpan:1,colSpan:1})]));
  assert.deepEqual(normalizeRichText(unitSpan),doc(table([cell('A')])));
});

test('Schema rejects malformed, ragged, overlapping, out-of-bounds and aggregate oversized tables without changing values',()=>{
  const specimens=[doc(table([cell('A'),cell('B')],[cell('C')])),doc(table([cell('A',{rowSpan:2})])),doc(table([cell('A'),cell('B',{rowSpan:2})],[cell('C',{colSpan:2})])),doc(table([cell('A',{colSpan:25})])),doc(table([cell('A',{rowSpan:101})])),doc(table([null])),doc(table([])),doc(table(...Array.from({length:101},()=>[cell('A')]))),...['2',0,-1,1.5,null,{},Infinity].map(rowSpan=>doc(table([cell('A',{rowSpan})])))];
  for(const specimen of specimens){const before=structuredClone(specimen);assert.throws(()=>normalizeRichText(specimen));assert.deepEqual(specimen,before)}
  const large=width=>table([cell('X',{colSpan:width,rowSpan:100})],...Array.from({length:99},()=>[]));
  assert.doesNotThrow(()=>normalizeRichText(doc(large(24),large(24),large(2))));
  assert.throws(()=>normalizeRichText(doc(large(24),large(24),large(3))),/5000/);
});

test('Insert and delete rows and columns account for spans and preserve anchors/content',()=>{
  const source=structuredClone(merged);
  const row=editRichTextTable(source,target(1,0),'insert-row-before');
  assert.deepEqual(logicalMatrix(row.document.blocks[0]),[['A',null,'B'],['','',null],['C','D',null]]);
  assert.equal(row.document.blocks[0].rows[0].cells[1].rowSpan,3);
  assert.deepEqual(row.target,target(1,0));
  assert.deepEqual(editRichTextTable(row.document,row.target,'delete-row').document,source);
  const column=editRichTextTable(source,target(1,0),'insert-column-after');
  assert.deepEqual(logicalMatrix(column.document.blocks[0]),[['A',null,null,'B'],['C','','D',null]]);
  assert.equal(column.document.blocks[0].rows[0].cells[0].colSpan,3);
  assert.deepEqual(editRichTextTable(column.document,column.target,'delete-column').document,source);
  const deletedRow=editRichTextTable(source,target(0,0),'delete-row');
  assert.deepEqual(logicalMatrix(deletedRow.document.blocks[0]),[['C','D','B']],'a merged anchor on a deleted row survives in its remaining rows');
  assert.deepEqual(editRichTextTable(source,target(0,0),'delete-column').document,doc(table([cell('A'),cell('B',{rowSpan:2})],[cell('D')])));
  assert.deepEqual(source,merged);
  assert.throws(()=>editRichTextTable(doc(table([cell('x')])),target(0,0),'delete-row'),/utolsó/);
  assert.throws(()=>editRichTextTable(doc(table([cell('x')])),target(0,0),'delete-column'),/utolsó/);
});

test('Merge and split preserve marks, links, header semantics and exact rectangular geometry',()=>{
  const input=doc(table([cell('A',{children:[run('A',['bold'])]}),cell('B',{children:[{...run('B'),link:{href:'/p/b'}}]})],[cell('C'),cell('D')]));
  const mergedRight=editRichTextTable(input,target(0,0),'merge-right');
  const head=mergedRight.document.blocks[0].rows[0].cells[0];
  assert.equal(head.colSpan,2);assert.equal(textOf(head),'A\nB');assert.deepEqual(head.children[0].marks,['bold']);assert.equal(head.children[2].link.href,'/p/b');
  const mergedBottom=editRichTextTable(mergedRight.document,target(1,0),'merge-right');
  const mergedFull=editRichTextTable(mergedBottom.document,target(0,0),'merge-down');
  assert.deepEqual(logicalMatrix(mergedFull.document.blocks[0]),[['A\nB\nC\nD',null],[null,null]]);
  const split=editRichTextTable(mergedFull.document,target(0,0),'split-cell');
  assert.deepEqual(logicalMatrix(split.document.blocks[0]),[['A\nB\nC\nD',''],['','']]);
  assert.equal(split.document.blocks[0].rows[0].cells[0].children[2].link.href,'/p/b');
  assert.throws(()=>editRichTextTable(merged,target(0,0),'merge-right'),/illeszkedő/);
  assert.throws(()=>editRichTextTable(doc(table([cell('A',{header:true}),cell('B')])),target(0,0),'merge-right'),/fejléc/);
  assert.throws(()=>editRichTextTable(legacy,target(0,0),'split-cell'),/nincs összevonva/);
  assert.deepEqual(input.blocks[0].rows[0].cells.map(textOf),['A','B']);
});

test('A native span operation is one undoable existing richtext command without publication',()=>{
  const state=createEditorState();execute(state,{type:'element.add',payload:{type:'richtext'}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:legacy}});
  const next=editRichTextTable(legacy,target(0,0),'merge-right').document;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:next}});
  const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
  assert.deepEqual(current(),next);execute(state,{type:'history.undo'});assert.deepEqual(current(),legacy);execute(state,{type:'history.redo'});assert.deepEqual(current(),next);
});


test('Insert table adds a bounded 2×2 block without replacing active text and returns an exact caret target',()=>{
  const source=doc({type:'paragraph',children:[run('Stay here')]},legacy.blocks[0]);
  const result=insertRichTextTable(source,0);
  assert.deepEqual(result.document.blocks[0],source.blocks[0]);assert.deepEqual(result.document.blocks[2],source.blocks[1]);
  assert.deepEqual(logicalMatrix(result.document.blocks[1]),[['',''],['','']]);
  assert.equal(result.document.blocks[1].rows[0].cells[0].header,true);assert.equal(result.document.blocks[1].rows[1].cells[0].header,false);
  assert.deepEqual(result.target,{blockIndex:1,rowIndex:0,cellIndex:0});
  assert.equal(source.blocks.length,2);
  assert.throws(()=>insertRichTextTable(source,null));
  const actions=richTextTableActionState(result.document,result.target);
  assert.equal(actions['merge-right'],true);assert.equal(actions['merge-down'],false);assert.equal(actions['split-cell'],false);
  assert.equal(richTextTableActionState(merged,target(0,0))['split-cell'],true);
});


test('Whole table removal keeps neighboring blocks and leaves an editable paragraph when needed',()=>{
  const source=doc({type:'paragraph',children:[run('Before')]},legacy.blocks[0],{type:'paragraph',children:[run('After')]});
  const result=editRichTextTable(source,{blockIndex:1,rowIndex:0,cellIndex:0},'delete-table');
  assert.deepEqual(result.document.blocks,[source.blocks[0],source.blocks[2]]);assert.equal(result.target,null);assert.equal(result.blockIndex,1);
  assert.deepEqual(editRichTextTable(legacy,target(0,0),'delete-table').document,doc({type:'paragraph',children:[run('')]}));
});

test('Cell semantic role and text alignment authoring preserve native span geometry, runs and unaffected cells',()=>{
  const rich=[{type:'text',text:'Merged',marks:['bold'],styles:{color:'#12345680'},link:{href:'/p/doc',target:'_self'}}];
  const source=doc(table([cell('',{colSpan:2,children:rich}),cell('B',{rowSpan:2})],[cell('C'),cell('D')]));
  const snapshot=structuredClone(source),address=target(0,0);
  assert.deepEqual(richTextTableCellFormat(source,address),{header:false,align:'default'});
  const header=editRichTextTable(source,address,'cell-header');
  assert.equal(header.changed,true);assert.equal(header.preserveSelection,true);assert.deepEqual(header.target,address);
  assert.deepEqual(richTextTableCellFormat(header.document,address),{header:true,align:'default'});
  assert.equal(header.document.blocks[0].rows[0].cells[0].colSpan,2);
  assert.deepEqual(header.document.blocks[0].rows[0].cells[0].children,rich);
  assert.deepEqual(logicalMatrix(header.document.blocks[0]),logicalMatrix(source.blocks[0]));
  assert.deepEqual(header.document.blocks[0].rows[0].cells[1],source.blocks[0].rows[0].cells[1]);
  assert.deepEqual(header.document.blocks[0].rows[1],source.blocks[0].rows[1]);
  for(const align of ['left','center','right','justify']){
    const action='cell-align-'+align,aligned=editRichTextTable(header.document,address,action);
    assert.deepEqual(richTextTableCellFormat(aligned.document,address),{header:true,align});
    assert.equal(aligned.preserveSelection,true);assert.deepEqual(aligned.target,address);
    assert.deepEqual(aligned.document.blocks[0].rows[0].cells[0].children,rich);
    assert.deepEqual(logicalMatrix(aligned.document.blocks[0]),logicalMatrix(source.blocks[0]));
    assert.equal(richTextTableActionState(aligned.document,address)[action],false);
    assert.equal(richTextTableActionState(aligned.document,address)['cell-align-default'],true);
    assert.equal(editRichTextTable(aligned.document,address,action).changed,false);
    const reset=editRichTextTable(aligned.document,address,'cell-align-default');
    assert.deepEqual(reset.document,header.document);
    assert.equal(Object.hasOwn(reset.document.blocks[0].rows[0].cells[0],'align'),false);
  }
  assert.equal(richTextTableActionState(header.document,address)['cell-header'],false);
  assert.equal(richTextTableActionState(header.document,address)['cell-data'],true);
  assert.equal(richTextTableActionState(header.document,address)['cell-align-default'],false);
  assert.equal(editRichTextTable(header.document,address,'cell-header').changed,false);
  assert.equal(editRichTextTable(header.document,address,'cell-align-default').changed,false);
  assert.deepEqual(editRichTextTable(header.document,address,'cell-data').document,source);
  assert.deepEqual(source,snapshot);
  for(const bad of [null,target(-1,0),target(2,0),target(0,99),{...address,blockIndex:1}]){
    assert.equal(richTextTableCellFormat(source,bad),null);
    assert.deepEqual(richTextTableActionState(source,bad),{});
    assert.throws(()=>editRichTextTable(source,bad,'cell-header'));
  }
  for(const bad of ['cell-align-center;position:fixed','__proto__','cell-align-foo'])assert.throws(()=>editRichTextTable(source,address,bad),/Ismeretlen/);
  assert.deepEqual(source,snapshot);
});

test('Cell role and alignment are distinct Undo/Redo transactions on the existing Rich Text command',()=>{
  const state=createEditorState();execute(state,{type:'element.add',payload:{type:'richtext'}});
  const nodeId=state.selection.primaryId,address=target(0,1);
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:legacy}});
  const header=editRichTextTable(legacy,address,'cell-header').document;
  const aligned=editRichTextTable(header,address,'cell-align-right').document;
  for(const document of [header,aligned])execute(state,{type:'richtext.content.set',payload:{nodeId,document}});
  const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
  assert.deepEqual(current(),aligned);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),header);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),legacy);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),header);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),aligned);
});

test('Cell-local bookmark survives semantic metadata history but never changed structure or inline data',()=>{
  const address=target(0,0),bookmark={target:address,from:0,to:1,backward:true};
  const header=editRichTextTable(merged,address,'cell-header').document;
  const aligned=editRichTextTable(header,address,'cell-align-justify').document;
  for(const [a,b] of [[merged,header],[header,aligned],[aligned,header],[aligned,merged]])
    assert.equal(richTextTableCellBookmarkCompatible(a,b,bookmark),true);
  assert.equal(richTextTableCellBookmarkCompatible(aligned,aligned,{...bookmark,to:100}),false);
  assert.equal(richTextTableCellBookmarkCompatible(aligned,merged,{...bookmark,target:target(1,99)}),false);
  const structural=editRichTextTable(aligned,address,'split-cell').document;
  assert.equal(richTextTableCellBookmarkCompatible(aligned,structural,bookmark),false);
  const different=structuredClone(aligned);different.blocks[0].rows[0].cells[0].children[0].text='Different';
  assert.equal(richTextTableCellBookmarkCompatible(aligned,different,bookmark),false);
  const linkChanged=structuredClone(aligned);linkChanged.blocks[0].rows[0].cells[0].children[0].link={href:'/p/different'};
  assert.equal(richTextTableCellBookmarkCompatible(aligned,linkChanged,bookmark),false);
  assert.equal(richTextTableCellBookmarkCompatible(aligned,doc(...aligned.blocks,{type:'paragraph',children:[run('New')]}),bookmark),false);
  assert.equal(richTextTableCellBookmarkCompatible(null,aligned,bookmark),false);
});
