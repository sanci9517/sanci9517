/* Native Rich Text table editing. Operations address physical cells, while
 * geometry uses logical slot coordinates. Every operation is an immutable,
 * validated single-document transaction for the existing Undo/Redo command. */
import {normalizeRichText} from './schema.js?v=20261208-editor-d-lifecycle-next-v1';
import {richTextTableGrid,MAX_RICH_TEXT_TABLE_ROWS,MAX_RICH_TEXT_TABLE_COLUMNS} from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';

const emptyCell=(header=false,align)=>({header,...(align?{align}:{}),children:[{type:'text',text:'',marks:[]}]});
const hasText=children=>children.some(run=>run.text.length>0);
const physicalTarget=(blockIndex,origin)=>({blockIndex,rowIndex:origin.row,cellIndex:origin.index});

const modelBlocks=surface=>Array.from(surface.childNodes).filter(node=>node.nodeType===1||(node.nodeType===3&&node.nodeValue?.trim()));

/** A valid insertion location is a single active canonical block. */
export function getRichTextTableInsertionTarget(surface){
  const selection=surface?.ownerDocument?.getSelection();
  if(!selection?.rangeCount||!surface.contains(selection.anchorNode)||!surface.contains(selection.focusNode))return null;
  const top=node=>{while(node&&node.parentNode!==surface)node=node.parentNode;return node};
  const block=top(selection.anchorNode);
  if(!block||block!==top(selection.focusNode))return null;
  const index=modelBlocks(surface).indexOf(block);
  return index<0?null:index;
}

export function getRichTextTableCellTarget(surface){
  const selection=surface?.ownerDocument?.getSelection();
  if(!selection?.rangeCount||!surface.contains(selection.anchorNode)||!surface.contains(selection.focusNode))return null;
  const find=node=>(node.nodeType===1?node:node.parentElement)?.closest('td,th');
  const cell=find(selection.anchorNode);
  if(!cell||cell!==find(selection.focusNode))return null;
  const table=cell.closest('table');
  if(table?.parentElement!==surface)return null;
  const blockIndex=modelBlocks(surface).indexOf(table);
  return {blockIndex,rowIndex:cell.parentElement.rowIndex,cellIndex:cell.cellIndex};
}

/** Native typing/deletion cannot replace multiple table cells or a table
 * plus adjacent text. Structural removal belongs to an undoable operation. */
export function crossesRichTextTableBoundary(surface){
  const selection=surface?.ownerDocument?.getSelection();
  if(!selection?.rangeCount||selection.isCollapsed||!surface.contains(selection.anchorNode)||!surface.contains(selection.focusNode))return false;
  if(getRichTextTableCellTarget(surface))return false;
  const range=selection.getRangeAt(0);
  return Array.from(surface.children).some(block=>block.tagName==='TABLE'&&range.intersectsNode(block));
}

export function restoreRichTextTableCellTarget(surface,target){
  if(!surface)return false;
  const blocks=modelBlocks(surface);
  const block=blocks[target?.blockIndex],cell=block?.rows?.[target?.rowIndex]?.cells?.[target?.cellIndex];
  if(!cell||block.tagName!=='TABLE')return false;
  const doc=surface.ownerDocument,range=doc.createRange(),selection=doc.getSelection();
  if(!selection)return false;
  surface.focus({preventScroll:true});range.selectNodeContents(cell);range.collapse(true);
  selection.removeAllRanges();selection.addRange(range);return true;
}

export function editRichTextTable(documentModel,target,action){
  const document=normalizeRichText(documentModel),blockIndex=target?.blockIndex;
  const table=document.blocks[blockIndex];
  if(!Number.isSafeInteger(blockIndex)||table?.type!=='table'||!Number.isSafeInteger(target.rowIndex)||!Number.isSafeInteger(target.cellIndex))throw new Error('Előbb helyezd a kurzort egy táblázatcellába.');
  const layout=richTextTableGrid(table.rows);
  const selected=layout.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
  if(!selected)throw new Error('A kiválasztott táblázatcella már nem létezik.');
  if(action==='delete-table'){
    document.blocks.splice(blockIndex,1);
    if(!document.blocks.length)document.blocks.push({type:'paragraph',children:[{type:'text',text:'',marks:[]}]});
    const nextBlockIndex=Math.min(blockIndex,document.blocks.length-1),nextBlock=document.blocks[nextBlockIndex];
    const target=nextBlock.type==='table'?physicalTarget(nextBlockIndex,richTextTableGrid(nextBlock.rows).origins[0]):null;
    return {document:normalizeRichText(document),target,blockIndex:nextBlockIndex};
  }
  let {height,width}=layout,focusRow=selected.row,focusColumn=selected.column;
  let origins=layout.origins.map(o=>({...o}));
  const current=origins.find(o=>o.row===selected.row&&o.column===selected.column);
  const blank=(row,column,header=false,align)=>({row,column,rowSpan:1,colSpan:1,cell:emptyCell(header,align)});
  const covered=(row,column)=>origins.some(o=>o.row<=row&&row<o.row+o.rowSpan&&o.column<=column&&column<o.column+o.colSpan);
  if(action==='insert-row-before'||action==='insert-row-after'){
    if(height>=MAX_RICH_TEXT_TABLE_ROWS)throw new Error('A táblázat legfeljebb 100 sort tartalmazhat.');
    const at=current.row+(action.endsWith('after')?current.rowSpan:0),reference=action.endsWith('after')?at-1:at;
    for(const o of origins){if(o.row>=at)o.row++;else if(o.row+o.rowSpan>at)o.rowSpan++}
    height++;focusRow=at;
    for(let x=0;x<width;x++)if(!covered(at,x))origins.push(blank(at,x,layout.grid[reference][x].cell.header));
  }else if(action==='insert-column-before'||action==='insert-column-after'){
    if(width>=MAX_RICH_TEXT_TABLE_COLUMNS)throw new Error('A táblázat legfeljebb 24 oszlopot tartalmazhat.');
    const at=current.column+(action.endsWith('after')?current.colSpan:0),reference=action.endsWith('after')?at-1:at;
    for(const o of origins){if(o.column>=at)o.column++;else if(o.column+o.colSpan>at)o.colSpan++}
    width++;focusColumn=at;
    for(let y=0;y<height;y++)if(!covered(y,at))origins.push(blank(y,at,layout.grid[y][reference].cell.header));
  }else if(action==='delete-row'||action==='delete-column'){
    const vertical=action==='delete-row',positionKey=vertical?'row':'column',spanKey=vertical?'rowSpan':'colSpan',at=current[positionKey];
    if((vertical?height:width)===1)throw new Error('Az utolsó sor/oszlop nem törölhető. Töröld inkább a teljes táblázatblokkot.');
    origins=origins.filter(o=>{
      if(o[positionKey]>at)o[positionKey]--;
      else if(o[positionKey]+o[spanKey]>at){if(o[spanKey]===1)return false;o[spanKey]--}
      return true;
    });
    if(vertical){height--;focusRow=Math.min(at,height-1)}else{width--;focusColumn=Math.min(at,width-1)}
  }else if(action==='merge-right'||action==='merge-down'){
    const right=action==='merge-right',neighborRow=current.row+(right?0:current.rowSpan),neighborColumn=current.column+(right?current.colSpan:0);
    const adjacent=origins.find(o=>o.row===neighborRow&&o.column===neighborColumn);
    if(!adjacent||(right?adjacent.rowSpan!==current.rowSpan:adjacent.colSpan!==current.colSpan)||adjacent.cell.header!==current.cell.header)throw new Error('Csak pontosan illeszkedő, azonos fejléc-típusú szomszédos cellákat lehet összevonni.');
    const a=current.cell.children,b=adjacent.cell.children;
    if(hasText(b))current.cell.children=hasText(a)?[...a,{type:'text',text:'\n',marks:[]},...b]:b;
    if(right)current.colSpan+=adjacent.colSpan;else current.rowSpan+=adjacent.rowSpan;
    origins=origins.filter(o=>o!==adjacent);
  }else if(action==='split-cell'){
    const {row,column,rowSpan,colSpan}=current;
    if(rowSpan===1&&colSpan===1)throw new Error('Ez a cella nincs összevonva.');
    current.rowSpan=current.colSpan=1;
    for(let y=row;y<row+rowSpan;y++)for(let x=column;x<column+colSpan;x++)if(y!==row||x!==column)origins.push(blank(y,x,current.cell.header,current.cell.align));
  }else throw new Error('Ismeretlen táblázatművelet.');
  const rows=Array.from({length:height},()=>({cells:[]}));
  for(const o of origins.sort((a,b)=>a.row-b.row||a.column-b.column)){
    const {rowSpan:oldRowSpan,colSpan:oldColSpan,...cell}=o.cell;
    rows[o.row].cells.push({...cell,...(o.rowSpan>1?{rowSpan:o.rowSpan}:{}),...(o.colSpan>1?{colSpan:o.colSpan}:{})});
  }
  const next=richTextTableGrid(rows);
  if(next.height!==height||next.width!==width||next.origins.some((o,i)=>o.row!==origins[i].row||o.column!==origins[i].column))throw new Error('A táblázatművelet érvénytelen cellaelrendezést eredményezne.');
  table.rows=rows;
  return {document:normalizeRichText(document),target:physicalTarget(blockIndex,next.grid[focusRow][focusColumn])};
}

/** A new table is inserted *after* the active block, never replacing text. */
export function insertRichTextTable(documentModel,blockIndex){
  const document=normalizeRichText(documentModel);
  if(!Number.isSafeInteger(blockIndex)||blockIndex<0||blockIndex>=document.blocks.length)throw new Error('Előbb helyezd a kurzort egy szövegblokkba.');
  const index=blockIndex+1;
  document.blocks.splice(index,0,{type:'table',rows:[{cells:[emptyCell(true),emptyCell(true)]},{cells:[emptyCell(),emptyCell()]}]});
  return {document:normalizeRichText(document),target:{blockIndex:index,rowIndex:0,cellIndex:0}};
}

export function richTextTableActionState(documentModel,target){
  const result={};
  try{
    const table=documentModel.blocks[target.blockIndex];
    if(table.type!=='table')return result;
    const {origins,width,height}=richTextTableGrid(table.rows);
    const current=origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
    if(!current)return result;
    const right=origins.find(o=>o.row===current.row&&o.column===current.column+current.colSpan);
    const down=origins.find(o=>o.row===current.row+current.rowSpan&&o.column===current.column);
    return {
      'insert-row-before':height<MAX_RICH_TEXT_TABLE_ROWS,'insert-row-after':height<MAX_RICH_TEXT_TABLE_ROWS,
      'insert-column-before':width<MAX_RICH_TEXT_TABLE_COLUMNS,'insert-column-after':width<MAX_RICH_TEXT_TABLE_COLUMNS,
      'delete-row':height>1,'delete-column':width>1,'delete-table':true,
      'merge-right':Boolean(right&&right.rowSpan===current.rowSpan&&right.cell.header===current.cell.header),
      'merge-down':Boolean(down&&down.colSpan===current.colSpan&&down.cell.header===current.cell.header),
      'split-cell':current.rowSpan>1||current.colSpan>1
    };
  }catch{return result}
}
