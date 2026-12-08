import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeRichText} from '../core/schema.js';
import {richTextTableGrid} from '../core/richtext-table-grid.js';
import {editRichTextTable,insertRichTextTable,richTextTableInsertState,mergeRichTextTableRange,richTextTableRangeState,richTextTableCopyState,richTextTableRangeActionState,editRichTextTableRange,copyRichTextTableRange,pasteRichTextTableRange,richTextTableActionState,richTextTableCellFormat,richTextTableCellBookmarkCompatible,remapRichTextTableMoveBookmark} from '../core/richtext-table-operations.js';
import {richTextToPlainText} from '../core/richtext-engine.js';
import {richTextTableClipboardText,importRichTextTableClipboard} from '../core/richtext-table-clipboard.js';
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

test('Configurable table insertion creates bounded native dimensions, role and valid placement without replacing content',()=>{
  const paragraph={type:'paragraph',children:[run('Intro')]};
  const source=doc(paragraph,legacy.blocks[0],{type:'paragraph',children:[run('Outro')]});
  const before=structuredClone(source);
  const defaultTable=insertRichTextTable(source,0);
  assert.equal(defaultTable.document.blocks[1].rows.length,2);
  assert.deepEqual(defaultTable.document.blocks[1].rows.map(row=>row.cells.map(c=>c.header)),[[true,true],[false,false]]);
  const result=insertRichTextTable(source,1,{rows:3,columns:4,headerRow:false});
  assert.deepEqual(result.target,{blockIndex:2,rowIndex:0,cellIndex:0});
  assert.equal(result.document.blocks.length,4);
  assert.deepEqual(result.document.blocks[0],paragraph);
  assert.deepEqual(result.document.blocks[1],legacy.blocks[0]);
  assert.deepEqual(result.document.blocks[3],source.blocks[2]);
  assert.deepEqual(logicalMatrix(result.document.blocks[2]),Array.from({length:3},()=>Array(4).fill('')));
  assert.ok(result.document.blocks[2].rows.every(row=>row.cells.every(c=>!c.header)));
  const maximum=insertRichTextTable(doc(paragraph),0,{rows:100,columns:24,headerRow:true}).document.blocks[1];
  assert.equal(maximum.rows.length,100);
  assert.ok(maximum.rows.every(row=>row.cells.length===24));
  assert.ok(maximum.rows[0].cells.every(c=>c.header));
  assert.ok(maximum.rows.slice(1).every(row=>row.cells.every(c=>!c.header)));
  assert.deepEqual(source,before);
});

test('Configurable size admission rejects forged values and counts merged logical slots across tables',()=>{
  const source=doc({type:'paragraph',children:[run('Intro')]});
  const before=structuredClone(source);
  for(const options of [null,[],{rows:'3'},{rows:0},{rows:-1},{rows:101},{rows:1.5},
    {rows:Infinity},{columns:25},{columns:NaN},{columns:0},{headerRow:1},{headerRow:'true'}]){
    assert.equal(richTextTableInsertState(source,0,options).allowed,false);
    assert.throws(()=>insertRichTextTable(source,0,options));
  }
  for(const index of [null,undefined,-1,1,'0']){
    assert.equal(richTextTableInsertState(source,index).allowed,false);
    assert.throws(()=>insertRichTextTable(source,index));
  }
  const big=table([cell('A',{rowSpan:100,colSpan:24})],...Array.from({length:99},()=>[]));
  const near=doc(big,big);
  assert.equal(richTextTableInsertState(near,0,{rows:10,columns:20}).allowed,true,'5000 exact slots are legal');
  assert.equal(richTextTableInsertState(near,0,{rows:10,columns:21}).allowed,false);
  assert.throws(()=>insertRichTextTable(near,0,{rows:10,columns:21}),/5000/);
  const inserted=insertRichTextTable(near,0,{rows:10,columns:20}).document;
  assert.equal(inserted.blocks.length,3);
  assert.deepEqual(source,before);
});

test('Rectangular range merge preserves complete marked and linked physical contents in row-major order',()=>{
  const rich=[{type:'text',text:'A',marks:['bold'],styles:{color:'#12345680'},link:{href:'/p/a'}}];
  const code=[{type:'text',text:'C',marks:['code'],styles:{fontSize:'24px'}}];
  const original=doc(table([cell('A',{children:rich}),cell('B',{colSpan:2}),cell('Outside top')],
    [cell('',{children:code}),cell('D'),cell('E'),cell('Outside bottom')]),{type:'paragraph',children:[run('Unchanged')]});
  const before=structuredClone(original);
  const a=target(0,0),e=target(1,2);
  assert.deepEqual(richTextTableRangeState(original,a,e),{allowed:true,rows:2,columns:3,cells:5,targets:[target(0,0),target(0,1),target(1,0),target(1,1),target(1,2)]});
  const merge=mergeRichTextTableRange(original,e,a);
  assert.deepEqual(merge.target,a);assert.equal(merge.changed,true);
  assert.deepEqual(mergeRichTextTableRange(original,a,e).document,merge.document);
  assert.deepEqual(logicalMatrix(merge.document.blocks[0]),[['A\nB\nC\nD\nE',null,null,'Outside top'],[null,null,null,'Outside bottom']]);
  const mergedCell=merge.document.blocks[0].rows[0].cells[0];
  assert.equal(mergedCell.rowSpan,2);assert.equal(mergedCell.colSpan,3);
  assert.deepEqual(mergedCell.children[0],rich[0]);assert.deepEqual(mergedCell.children[4],code[0]);
  assert.deepEqual(merge.document.blocks[1],original.blocks[1]);
  assert.deepEqual(original,before,'source must not be mutated');
  const split=editRichTextTable(merge.document,merge.target,'split-cell').document;
  assert.deepEqual(logicalMatrix(split.blocks[0]),[['A\nB\nC\nD\nE','','','Outside top'],['','','','Outside bottom']]);
});

test('Rectangular merge refuses partial spans, mixed roles or alignment, nonexistent corners and cross-table ranges',()=>{
  const partial=doc(table([cell('A',{rowSpan:2}),cell('B'),cell('C')],[cell('D',{colSpan:2})],[cell('E'),cell('F'),cell('G')]));
  const a=target(0,1),b=target(2,1); // logical column 2 intersects only half of D
  const original=structuredClone(partial);
  assert.equal(richTextTableRangeState(partial,a,b).allowed,false);
  assert.throws(()=>mergeRichTextTableRange(partial,a,b),/részben/);
  for(const other of [null,target(-1,0),target(0,99),target(0,1),{...b,blockIndex:1}]){
    assert.equal(richTextTableRangeState(partial,a,other).allowed,false);
    assert.throws(()=>mergeRichTextTableRange(partial,a,other));
  }
  const roles=doc(table([cell('A',{header:true}),cell('B')],[cell('C'),cell('D')]));
  assert.throws(()=>mergeRichTextTableRange(roles,target(0,0),target(1,1)),/Fejléc/);
  const aligns=doc(table([cell('A',{align:'left'}),cell('B',{align:'right'})],[cell('C'),cell('D')]));
  assert.throws(()=>mergeRichTextTableRange(aligns,target(0,0),target(1,1)),/azonos igazítású/);
  const separate=doc(partial.blocks[0],legacy.blocks[0]);
  assert.throws(()=>mergeRichTextTableRange(separate,a,{blockIndex:1,rowIndex:0,cellIndex:1}),/ugyanabban a táblázatban/);
  assert.deepEqual(partial,original);
});

test('Range merge and configured insert are distinct single Page Model history operations',()=>{
  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'richtext'}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:legacy}});
  const merged=mergeRichTextTableRange(legacy,target(0,1),target(1,0)).document;
  const inserted=insertRichTextTable(merged,0,{rows:4,columns:3,headerRow:false}).document;
  const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
  for(const document of [merged,inserted])execute(state,{type:'richtext.content.set',payload:{nodeId,document}});
  assert.deepEqual(current(),inserted);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),merged);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),legacy);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),merged);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),inserted);
});

test('Copy supports complete mixed-role/align ranges, preserves spans, styles, links and detaches the selection',()=>{
  const rich=[{type:'text',text:'A\nquoted\t"value"',marks:['bold','italic'],styles:{color:'#12345680',fontSize:'24px'},link:{href:'/p/a',target:'_self'}}];
  const original=doc(table([cell('outside'),cell('A',{header:true,colSpan:2,align:'right',children:rich}),cell('B')],
    [cell('outside'),cell('C',{rowSpan:2}),cell('D',{align:'center'}),cell('E')],
    [cell('outside'),cell('F'),cell('G')]));
  const before=structuredClone(original);
  const a=target(0,1),g=target(2,2);
  assert.equal(richTextTableRangeState(original,a,g).allowed,false,'mixed roles cannot merge');
  assert.equal(richTextTableCopyState(original,a,g).allowed,true,'same mixed roles can copy');
  const fragment=copyRichTextTableRange(original,g,a);
  assert.deepEqual(logicalMatrix(fragment.blocks[0]),[['A\nquoted\t"value"',null,'B'],['C','D','E'],[null,'F','G']]);
  assert.deepEqual(fragment.blocks[0].rows[0].cells[0].children,rich);
  assert.equal(fragment.blocks[0].rows[0].cells[0].header,true);
  assert.equal(fragment.blocks[0].rows[0].cells[0].align,'right');
  assert.equal(fragment.blocks[0].rows[1].cells[0].rowSpan,2);
  const plain=importRichTextTableClipboard({text:richTextTableClipboardText(fragment)});
  assert.equal(plain.plainText,true);
  assert.deepEqual(logicalMatrix(plain.document.blocks[0]),[['A\nquoted\t"value"','','B'],['C','D','E'],['','F','G']]);
  fragment.blocks[0].rows[0].cells[0].children[0].text='Changed copy';
  assert.deepEqual(original,before,'copy must be detached');
  const one=copyRichTextTableRange(original,a,a);
  assert.deepEqual(logicalMatrix(one.blocks[0]),[['A\nquoted\t"value"',null]]);
  assert.equal(richTextTableCopyState(original,target(1,2),g).allowed,true);
  assert.throws(()=>copyRichTextTableRange(original,target(0,2),target(2,1)),/részben/);
  assert.throws(()=>copyRichTextTableRange(original,a,{...g,blockIndex:9}),/ugyanabban/);
});

test('Whole rectangle role/alignment editing preserves complete merged geometry, rich runs, outside cells and neighbor blocks',()=>{
  const rich=[{type:'text',text:'A',marks:['bold','italic'],styles:{color:'#123456',fontSize:'24px'},link:{href:'/p/a',target:'_self'}}];
  const source=doc(table([cell('outside',{align:'justify'}),cell('A',{header:true,colSpan:2,align:'right',children:rich}),cell('B')],
    [cell('outside'),cell('C',{rowSpan:2}),cell('D',{align:'center'}),cell('E')],
    [cell('outside'),cell('F'),cell('G')]),{type:'paragraph',children:[run('Stay here')]});
  const before=structuredClone(source),start=target(0,1),end=target(2,2);
  assert.equal(richTextTableRangeState(source,start,end).allowed,false,'mixed roles cannot merge');
  const available=richTextTableRangeActionState(source,start,end);
  assert.equal(available['range-header'],true);assert.equal(available['range-data'],true);
  assert.equal(available['range-align-center'],true);assert.equal(available['range-clear'],true);
  const headers=editRichTextTableRange(source,end,start,'range-header');
  assert.equal(headers.changed,true);assert.equal(headers.preserveSelection,true);
  assert.deepEqual(headers.target,start);assert.deepEqual(source,before);
  for(const [rowIndex,row] of headers.document.blocks[0].rows.entries()){
    assert.deepEqual(row.cells[0],source.blocks[0].rows[rowIndex].cells[0],'outside cell is unchanged');
    assert.ok(row.cells.slice(1).every(cell=>cell.header===true),'all complete origins get role');
  }
  assert.equal(editRichTextTableRange(headers.document,start,end,'range-header').changed,false);
  assert.equal(richTextTableRangeActionState(headers.document,start,end)['range-header'],false);
  const aligned=editRichTextTableRange(headers.document,start,end,'range-align-center').document;
  assert.ok(aligned.blocks[0].rows.every(row=>row.cells.slice(1).every(cell=>cell.align==='center')));
  assert.deepEqual(logicalMatrix(aligned.blocks[0]),logicalMatrix(source.blocks[0]));
  const geometry=table=>richTextTableGrid(table.rows).origins.map(({row,index,column,rowSpan,colSpan})=>({row,index,column,rowSpan,colSpan}));
  assert.deepEqual(geometry(source.blocks[0]),geometry(aligned.blocks[0]));
  assert.deepEqual(aligned.blocks[0].rows[0].cells[1].children,rich);
  assert.deepEqual(aligned.blocks[1],source.blocks[1]);
  const defaulted=editRichTextTableRange(aligned,start,end,'range-align-default').document;
  assert.ok(defaulted.blocks[0].rows.every(row=>row.cells.slice(1).every(cell=>!Object.hasOwn(cell,'align'))));
  assert.equal(defaulted.blocks[0].rows[0].cells[0].align,'justify');
});

test('Range clear preserves every cell role, span and alignment, canonicalizes empty contents and rejects partial/cross-table/forged addresses',()=>{
  const source=doc(table([cell('A',{header:true,colSpan:2,align:'left',children:[run('A',['bold'])]}),cell('B')],
    [cell('C',{rowSpan:2,align:'right'}),cell('D'),cell('E')],
    [cell('F'),cell('G')]),legacy.blocks[0]);
  const before=structuredClone(source),start=target(0,0),end=target(2,0);
  // A span intersects a rectangle selected from B and F only partially.
  for(const [a,b] of [[target(0,1),target(2,0)],[start,{...end,blockIndex:1}],[target(99,0),end],[null,end]]){
    assert.deepEqual(richTextTableRangeActionState(source,a,b),{});
    for(const action of ['range-clear','range-header','range-align-justify']){
      assert.throws(()=>editRichTextTableRange(source,a,b,action));
      assert.deepEqual(source,before);
    }
  }
  assert.throws(()=>editRichTextTableRange(source,start,end,'__proto__'),/Ismeretlen/);
  const clear=editRichTextTableRange(source,start,end,'range-clear');
  assert.equal(clear.changed,true);assert.equal(clear.preserveSelection,false);
  assert.deepEqual(clear.target,start);
  const expected=structuredClone(source);
  expected.blocks[0].rows[0].cells[0].children=[run('')];
  for(const cell of expected.blocks[0].rows[1].cells.slice(0,2))cell.children=[run('')];
  expected.blocks[0].rows[2].cells[0].children=[run('')];
  assert.deepEqual(clear.document,expected);
  assert.deepEqual(source,before);
  assert.equal(richTextTableRangeActionState(clear.document,start,end)['range-clear'],false);
  assert.equal(editRichTextTableRange(clear.document,start,end,'range-clear').changed,false);
  const emptyStyles=doc(table([cell('',{children:[run('',['bold']),run('')]})]));
  const emptyClear=editRichTextTableRange(emptyStyles,target(0,0),target(0,0),'range-clear');
  assert.deepEqual(emptyClear.document,doc(table([cell('')])));
  assert.equal(emptyClear.changed,true);
});

test('Range editing is one discrete Page Model history operation and cannot write through a locked node',()=>{
  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'richtext'}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:legacy}});
  const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
  const aligned=editRichTextTableRange(current(),target(0,0),target(1,1),'range-align-justify').document;
  const cleared=editRichTextTableRange(aligned,target(0,0),target(1,1),'range-clear').document;
  for(const document of [aligned,cleared])execute(state,{type:'richtext.content.set',payload:{nodeId,document}});
  assert.deepEqual(current(),cleared);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),aligned);
  execute(state,{type:'history.undo'});assert.deepEqual(current(),legacy);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),aligned);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),cleared);
  execute(state,{type:'element.lock.set',payload:{nodeId,locked:true}});
  const lockedBefore=structuredClone(state.document);
  assert.throws(()=>execute(state,{type:'richtext.content.set',payload:{nodeId,document:aligned}}));
  assert.deepEqual(state.document,lockedBefore);
});

test('Rich clipboard overlay preserves source metadata and exact geometry, leaves all non-target cells and blocks intact',()=>{
  const source=doc(table([cell('Header',{header:true,colSpan:2,align:'center',children:[run('Header',['bold'])]})],
    [cell('Link',{rowSpan:2,children:[{...run('Link',['underline']),styles:{color:'#123456'},link:{href:'#anchor'}}]}),cell('Tail')],
    [cell('End')]));
  const destination=doc({type:'paragraph',children:[run('Intro')]},
    table([cell('top',{colSpan:4})],[cell('outside'),cell('1'),cell('2'),cell('outside',{rowSpan:3})],
      [cell('outside'),cell('3'),cell('4')],[cell('outside'),cell('5'),cell('6')]),source.blocks[0]);
  const before=structuredClone(destination),sourceBefore=structuredClone(source);
  const target={blockIndex:1,rowIndex:1,cellIndex:1};
  const result=pasteRichTextTableRange(destination,target,source);
  assert.equal(result.changed,true);
  assert.deepEqual(result.target,target);
  assert.deepEqual(logicalMatrix(result.document.blocks[1]),[['top',null,null,null],['outside','Header',null,'outside'],['outside','Link','Tail',null],['outside',null,'End',null]]);
  assert.deepEqual(result.document.blocks[1].rows[1].cells[1],source.blocks[0].rows[0].cells[0]);
  assert.deepEqual(result.document.blocks[1].rows[2].cells[1],source.blocks[0].rows[1].cells[0]);
  assert.deepEqual(result.document.blocks[0],destination.blocks[0]);
  assert.deepEqual(result.document.blocks[2],destination.blocks[2]);
  assert.deepEqual(destination,before);assert.deepEqual(source,sourceBefore);
  assert.equal(pasteRichTextTableRange(result.document,result.target,source).changed,false,'no-op overlay must not create history');
});

test('Clipboard rejects partial or overflowing spans, forged links, unsupported fragments and malformed TSV without mutation',()=>{
  const dest=doc(table([cell('A',{colSpan:2}),cell('B')],[cell('C'),cell('D'),cell('E')]));
  const before=structuredClone(dest);
  for(const [where,fragment] of [
    [target(0,0),doc(table([cell('X')]))], // only part of A
    [target(0,1),legacy], // overflows right
    [target(1,0),legacy], // overflows bottom
    [target(0,0),doc(table([cell('X',{colSpan:2})]),{type:'paragraph',children:[run('Extra')]})],
    [target(0,0),doc(table([cell('X',{colSpan:2,children:[{...run('X'),link:{href:'javascript:alert(1)'}}]})]))],
    [target(0,0),doc(table([cell('X',{colSpan:2,children:[{...run('X'),link:{href:'/api/admin/media/x'}}]})]))],
    [target(99,0),legacy]
  ]){
    assert.throws(()=>pasteRichTextTableRange(dest,where,fragment));
    assert.deepEqual(dest,before);
  }
  for(const text of ['', 'a\tb\nx','"unterminated', 'x'.repeat(250001),Array.from({length:101},()=> 'a').join('\n'),Array(25).fill('a').join('\t')])
    assert.throws(()=>importRichTextTableClipboard({text}));
  assert.deepEqual(logicalMatrix(importRichTextTableClipboard({text:'"a\nvalue"\n"b\tvalue"'}).document.blocks[0]),[['a\nvalue'],['b\tvalue']]);
  assert.deepEqual(logicalMatrix(importRichTextTableClipboard({text:'""'}).document.blocks[0]),[['']]);
});

test('Plain range paste retains destination role and alignment, removes local inline formatting and refuses merged geometry',()=>{
  const original=doc(table([cell('A',{header:true,align:'right',children:[run('A',['bold'])]}),cell('B',{align:'center'})],[cell('C'),cell('D')]));
  const fragment=importRichTextTableClipboard({text:'"two\tcolumns"\t"new\nline"'}).document;
  const result=pasteRichTextTableRange(original,target(0,0),fragment,{plainText:true}).document;
  assert.deepEqual(result.blocks[0].rows[0].cells,[cell('two\tcolumns',{header:true,align:'right'}),cell('new\nline',{align:'center'})]);
  assert.deepEqual(result.blocks[0].rows[1],original.blocks[0].rows[1]);
  const span=doc(table([cell('Merged',{colSpan:2})]));
  assert.throws(()=>pasteRichTextTableRange(span,target(0,0),fragment,{plainText:true}),/összevonás nélküli/);
  assert.throws(()=>pasteRichTextTableRange(original,target(0,0),span,{plainText:true}),/összevonás nélküli/);
});

test('Clipboard overlay is one discrete Page Model command, and copy creates no history entry',()=>{
  const state=createEditorState();
  execute(state,{type:'element.add',payload:{type:'richtext'}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:legacy}});
  const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
  const fragment=copyRichTextTableRange(current(),target(0,0),target(0,0));
  const result=pasteRichTextTableRange(current(),target(1,1),fragment);
  assert.deepEqual(current(),legacy);
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:result.document}});
  assert.equal(textOf(current().blocks[0].rows[1].cells[1]),'A');
  execute(state,{type:'history.undo'});assert.deepEqual(current(),legacy);
  execute(state,{type:'history.redo'});assert.deepEqual(current(),result.document);
});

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

test('Adjacent native table row/column movement preserves rich data and remaps exact physical targets',()=>{
  const rich=[{type:'text',text:'A',marks:['bold'],styles:{color:'#12345680'},link:{href:'/p/a'}}];
  const source=doc(table([cell('',{header:true,colSpan:2,align:'right',children:rich}),cell('B',{rowSpan:2})],[cell('C'),cell('D')]));
  const snapshot=structuredClone(source);
  const a=target(0,0),c=target(1,0),b=target(0,1);
  const row=editRichTextTable(source,a,'move-row-down');
  assert.deepEqual(logicalMatrix(row.document.blocks[0]),[['C','D','B'],['A',null,null]]);
  assert.deepEqual(row.target,target(1,0));assert.equal(row.preserveSelection,true);assert.equal(row.changed,true);
  assert.deepEqual(row.document.blocks[0].rows[1].cells[0],source.blocks[0].rows[0].cells[0]);
  assert.deepEqual(row.document.blocks[0].rows[0].cells[2],source.blocks[0].rows[0].cells[1]);
  assert.deepEqual(editRichTextTable(row.document,row.target,'move-row-up').document,source);
  const column=editRichTextTable(source,c,'move-column-right');
  assert.deepEqual(logicalMatrix(column.document.blocks[0]),[['A',null,'B'],['D','C',null]]);
  assert.deepEqual(column.target,target(1,1));
  assert.deepEqual(editRichTextTable(column.document,column.target,'move-column-left').document,source);
  assert.equal(richTextTableActionState(source,a)['move-row-up'],false);
  assert.equal(richTextTableActionState(source,b)['move-column-right'],false);
  assert.equal(richTextTableActionState(source,b)['move-column-left'],false,'merged header would split into discontiguous columns');
  assert.throws(()=>editRichTextTable(source,b,'move-column-left'),/összevont/);
  const moreRows=doc(table([cell('A',{rowSpan:2}),cell('B')],[cell('C')],[cell('D'),cell('E')]));
  assert.equal(richTextTableActionState(moreRows,target(2,0))['move-row-up'],false,'rowspan cannot split');
  assert.throws(()=>editRichTextTable(moreRows,target(2,0),'move-row-up'),/összevont/);
  assert.throws(()=>editRichTextTable(source,a,'move-row-up'),/táblázat széle/);
  assert.deepEqual(source,snapshot);
  const all=doc(table([cell('Covered',{rowSpan:2,colSpan:2})],[]));
  assert.equal(richTextTableActionState(all,target(0,0))['move-row-down'],false,'fully covered swap is a no-op');
  const same=doc(table([cell('A'),cell('A')]));
  assert.equal(richTextTableActionState(same,target(0,0))['move-column-right'],false,'identical cell swap keeps the same model');
  assert.equal(editRichTextTable(same,target(0,0),'move-column-right').changed,false);
});

test('Exact adjacent move bookmarks remap for Undo/Redo and refuse changed documents or ambiguous destinations',()=>{
 const before=doc({type:'paragraph',children:[run('Stay')]},legacy.blocks[0],{type:'paragraph',children:[run('After')]});
 const address={blockIndex:1,rowIndex:0,cellIndex:1},bookmark={target:address,from:0,to:1,backward:true};
 const moved=editRichTextTable(before,address,'move-row-down');
 const movedBookmark={...bookmark,target:moved.target};
 assert.deepEqual(remapRichTextTableMoveBookmark(before,moved.document,bookmark),movedBookmark);
 assert.deepEqual(remapRichTextTableMoveBookmark(moved.document,before,movedBookmark),bookmark);
 const movedCol=editRichTextTable(before,address,'move-column-left');
 assert.deepEqual(remapRichTextTableMoveBookmark(before,movedCol.document,bookmark),{...bookmark,target:movedCol.target});
 const changed=structuredClone(moved.document);changed.blocks[0].children[0].text='Different';
 assert.equal(remapRichTextTableMoveBookmark(before,changed,bookmark),null);
 const wrong=structuredClone(moved.document);wrong.blocks[1].rows[0].cells[0].children[0].text='Different';
 assert.equal(remapRichTextTableMoveBookmark(before,wrong,bookmark),null);
 assert.equal(remapRichTextTableMoveBookmark(before,before,bookmark),null);
 assert.equal(remapRichTextTableMoveBookmark(before,moved.document,{...bookmark,to:100}),null);
 const ambiguous=doc(table([cell('A'),cell('B')],[cell('B'),cell('A')]));
 const swap=editRichTextTable(ambiguous,target(0,0),'move-row-down');
 assert.deepEqual(swap.document,editRichTextTable(ambiguous,target(0,0),'move-column-right').document);
 assert.equal(remapRichTextTableMoveBookmark(ambiguous,swap.document,{target:target(0,0),from:0,to:1}),null);
 // Duplicate cell text alone is not proof of a metadata-only edit. The
 // previous physical index may now denote a differently styled cell.
 const semanticPattern=normalizeRichText(doc(table([cell('A',{header:true}),cell('A')],[cell('A'),cell('A',{header:true})])));
 const semanticSwap=editRichTextTable(semanticPattern,target(0,0),'move-row-down');
 const semanticBookmark={target:target(0,0),from:0,to:1};
 assert.equal(remapRichTextTableMoveBookmark(semanticPattern,semanticSwap.document,semanticBookmark),null);
 assert.equal(richTextTableCellBookmarkCompatible(semanticPattern,semanticSwap.document,semanticBookmark),false);
 const uniquePattern=normalizeRichText(doc(table([cell('A',{align:'right'}),cell('A')])));
 const uniqueSwap=editRichTextTable(uniquePattern,target(0,0),'move-column-right');
 assert.deepEqual(remapRichTextTableMoveBookmark(uniquePattern,uniqueSwap.document,semanticBookmark),{...semanticBookmark,target:target(0,1)});
 assert.equal(richTextTableCellBookmarkCompatible(uniquePattern,uniqueSwap.document,semanticBookmark),false);
 const state=createEditorState();execute(state,{type:'element.add',payload:{type:'richtext'}});
 const nodeId=state.selection.primaryId;
 execute(state,{type:'richtext.content.set',payload:{nodeId,document:before}});
 execute(state,{type:'richtext.content.set',payload:{nodeId,document:moved.document}});
 const current=()=>state.document.pages[state.document.activePageId].nodes[nodeId].props.richText;
 assert.deepEqual(current(),moved.document);
 execute(state,{type:'history.undo'});assert.deepEqual(current(),before);
 execute(state,{type:'history.redo'});assert.deepEqual(current(),moved.document);
});
