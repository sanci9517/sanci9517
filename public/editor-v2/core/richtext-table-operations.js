/* Native Rich Text table editing. Operations address physical cells, while
 * geometry uses logical slot coordinates. Every operation is an immutable,
 * validated single-document transaction for the existing Undo/Redo command. */
import {normalizeRichText} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {textOffsetWithin,locateRichTextOffset} from './richtext-selection-offset.js';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {richTextTableGrid,MAX_RICH_TEXT_TABLE_ROWS,MAX_RICH_TEXT_TABLE_COLUMNS,MAX_RICH_TEXT_TABLE_CELLS} from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';

const emptyCell=(header=false,align)=>({header,...(align?{align}:{}),children:[{type:'text',text:'',marks:[]}]});
const hasText=children=>children.some(run=>run.text.length>0);
const physicalTarget=(blockIndex,origin)=>({blockIndex,rowIndex:origin.row,cellIndex:origin.index});

const modelBlocks=surface=>Array.from(surface.childNodes).filter(node=>node.nodeType===1||(node.nodeType===3&&node.nodeValue?.trim()));
const CELL_FORMAT_ALIGNMENTS=Object.freeze({
  'cell-align-default':undefined,
  'cell-align-left':'left',
  'cell-align-center':'center',
  'cell-align-right':'right',
  'cell-align-justify':'justify'
});
const TABLE_MOVE_ACTIONS=Object.freeze({
  'move-row-up':{axis:'row',delta:-1},
  'move-row-down':{axis:'row',delta:1},
  'move-column-left':{axis:'column',delta:-1},
  'move-column-right':{axis:'column',delta:1}
});
const validCellAddress=target=>Boolean(target&&[target.blockIndex,target.rowIndex,target.cellIndex].every(value=>Number.isSafeInteger(value)&&value>=0));
const cellAt=(surface,target)=>{
  if(!surface||!validCellAddress(target))return null;
  const block=modelBlocks(surface)[target.blockIndex];
  return block?.tagName==='TABLE'?block.rows?.[target.rowIndex]?.cells?.[target.cellIndex]??null:null;
};
const cellForNode=node=>(node?.nodeType===1?node:node?.parentElement)?.closest('td,th')??null;

/** Read native cell metadata without conflating logical span slots and
 * physical cells. Missing/stale targets expose no cell-format action. */
export function richTextTableCellFormat(documentModel,target){
  if(!validCellAddress(target))return null;
  try{
    const table=documentModel?.blocks?.[target.blockIndex];
    if(table?.type!=='table')return null;
    const {origins}=richTextTableGrid(table.rows);
    const origin=origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
    if(!origin)return null;
    return {header:origin.cell.header===true,align:['left','center','right','justify'].includes(origin.cell.align)?origin.cell.align:'default'};
  }catch{return null}
}

/**
 * A history restore may swap the document object for an earlier cell-only
 * semantic/alignment revision. Retain the local bookmark only if the
 * entire structure and inline data are identical, ignoring header/align
 * on table cells. Never reuse physical indices after a structural edit.
 */
export function richTextTableCellBookmarkCompatible(previous,current,bookmark){
  const target=bookmark?.target,{from,to}=bookmark??{};
  if(!validCellAddress(target)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from)return false;
  try{
    if(previous?.schemaVersion!==current?.schemaVersion||previous?.type!==current?.type||
       !Array.isArray(previous?.blocks)||!Array.isArray(current?.blocks)||previous.blocks.length!==current.blocks.length)return false;
    const selected=current.blocks[target.blockIndex];
    if(selected?.type!=='table')return false;
    const origin=richTextTableGrid(selected.rows).origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
    if(!origin||!Array.isArray(origin.cell.children)||to>origin.cell.children.reduce((sum,run)=>sum+String(run.text??'').length,0))return false;
    const metadataCompatible=previous.blocks.every((block,i)=>{
      const next=current.blocks[i];
      if(!block||block.type!==next?.type)return false;
      if(block.type!=='table')return JSON.stringify(block)===JSON.stringify(next);
      const a=richTextTableGrid(block.rows),b=richTextTableGrid(next.rows);
      return a.width===b.width&&a.height===b.height&&a.origins.length===b.origins.length&&a.origins.every((cell,j)=>{
        const other=b.origins[j];
        return cell.row===other.row&&cell.column===other.column&&cell.index===other.index&&
          cell.rowSpan===other.rowSpan&&cell.colSpan===other.colSpan&&
          JSON.stringify(cell.cell.children)===JSON.stringify(other.cell.children);
      });
    });
    if(!metadataCompatible)return false;
    // Duplicate text can conceal a geometric swap of differently aligned
    // or header/data cells. Never accept its old physical index as a mere
    // metadata change; the exact move remapper must resolve it instead.
    const old=previous.blocks[target.blockIndex];
    if(JSON.stringify(old.rows)===JSON.stringify(selected.rows))return true;
    const before=richTextTableGrid(old.rows),originBefore=before.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
    return !Object.keys(TABLE_MOVE_ACTIONS).some(action=>{
      const move=planTableMove(before,originBefore,action);
      return move&&JSON.stringify(move.rows)===JSON.stringify(selected.rows);
    });
  }catch{return false}
}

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
  const cell=cellForNode(selection.anchorNode);
  if(!cell||cell!==cellForNode(selection.focusNode))return null;
  const table=cell.closest('table');
  if(table?.parentElement!==surface)return null;
  const blockIndex=modelBlocks(surface).indexOf(table);
  return {blockIndex,rowIndex:cell.parentElement.rowIndex,cellIndex:cell.cellIndex};
}

/**
 * A selection within a single physical cell has local UTF-16 offsets, not
 * a table-wide flattened offset. In particular offset 0 in cell B is not
 * the end of cell A, and the empty cell retains its own stable identity.
 */
export function getRichTextTableCellSelection(surface){
  const target=getRichTextTableCellTarget(surface);
  const cell=cellAt(surface,target),selection=surface?.ownerDocument?.getSelection();
  if(!cell||!selection?.rangeCount)return null;
  const range=selection.getRangeAt(0);
  const from=textOffsetWithin(cell,range.startContainer,range.startOffset);
  const to=textOffsetWithin(cell,range.endContainer,range.endOffset);
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from)return null;
  const backward=!selection.isCollapsed&&selection.anchorNode===range.endContainer&&selection.anchorOffset===range.endOffset;
  return {target,from,to,...(backward?{backward:true}:{})};
}

export function restoreRichTextTableCellSelection(surface,bookmark){
  const cell=cellAt(surface,bookmark?.target);
  const {from,to,backward}=bookmark??{};
  if(!cell||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from)return false;
  const max=textOffsetWithin(cell,cell,cell.childNodes.length);
  if(!Number.isSafeInteger(max)||to>max)return false;
  let start=locateRichTextOffset(cell,from),end=locateRichTextOffset(cell,to);
  // Empty cells can contain no Text node or merely a placeholder BR.
  if(max===0&&from===0&&to===0)start=end={node:cell,offset:0};
  if(!start||!end)return false;
  const doc=surface.ownerDocument,range=doc.createRange(),selection=doc.getSelection();
  if(!selection)return false;
  try{
    range.setStart(start.node,start.offset);range.setEnd(end.node,end.offset);
    surface.focus({preventScroll:true});
    selection.removeAllRanges();selection.addRange(range);
    if(backward&&!range.collapsed){
      if(typeof selection.setBaseAndExtent==='function')selection.setBaseAndExtent(end.node,end.offset,start.node,start.offset);
      else if(typeof selection.extend==='function'){selection.collapse(end.node,end.offset);selection.extend(start.node,start.offset)}
    }
    return true;
  }catch{return false}
}

/**
 * Tab traverses physical table cells exactly once, including merged cells.
 * At either table edge return false so native focus navigation can escape.
 * No document mutation, implicit row insertion or keyboard trap.
 */
export function navigateRichTextTableCell(surface,direction){
  if(direction!==1&&direction!==-1)return false;
  if(surface?.isContentEditable!==true)return false;
  const target=getRichTextTableCellTarget(surface),cell=cellAt(surface,target);
  if(!cell)return false;
  const table=cell.closest('table');
  if(table?.parentElement!==surface)return false;
  const cells=Array.from(table.rows).flatMap(row=>Array.from(row.cells));
  const index=cells.indexOf(cell),next=cells[index+direction];
  if(index<0||!next)return false;
  const nextTarget={blockIndex:target.blockIndex,rowIndex:next.parentElement.rowIndex,cellIndex:next.cellIndex};
  if(!restoreRichTextTableCellTarget(surface,nextTarget))return false;
  next.scrollIntoView?.({block:'nearest',inline:'nearest'});
  return true;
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
  const cell=cellAt(surface,target);
  if(!cell)return false;
  const doc=surface.ownerDocument,range=doc.createRange(),selection=doc.getSelection();
  if(!selection)return false;
  surface.focus({preventScroll:true});range.selectNodeContents(cell);range.collapse(true);
  selection.removeAllRanges();selection.addRange(range);return true;
}

/**
 * Swap adjacent logical row/column coordinates. Each physical cell keeps
 * exactly its covered slots; a permutation that would split a merged
 * interval is refused instead of widening, dropping or duplicating data.
 */
function planTableMove(layout,selected,action){
  const move=TABLE_MOVE_ACTIONS[action];
  if(!Object.hasOwn(TABLE_MOVE_ACTIONS,action)||!move||!selected)return null;
  const {axis,delta}=move,spanKey=axis==='row'?'rowSpan':'colSpan';
  const source=selected[axis],destination=source+delta,limit=axis==='row'?layout.height:layout.width;
  if(destination<0||destination>=limit)return null;
  const map=value=>value===source?destination:value===destination?source:value;
  const mapped=[];
  let chosen=null,changed=false;
  for(const origin of layout.origins){
    const slots=Array.from({length:origin[spanKey]},(_,i)=>map(origin[axis]+i));
    const first=Math.min(...slots),last=Math.max(...slots);
    if(last-first+1!==origin[spanKey])return null;
    const item={...origin,[axis]:first};
    changed ||= first!==origin[axis];
    mapped.push(item);
    if(origin===selected)chosen=item;
  }
  if(!changed||!chosen)return null;
  const rows=Array.from({length:layout.height},()=>({cells:[]}));
  mapped.sort((a,b)=>a.row-b.row||a.column-b.column);
  for(const item of mapped)rows[item.row].cells.push(item.cell);
  try{
    const next=richTextTableGrid(rows);
    if(next.width!==layout.width||next.height!==layout.height||next.origins.length!==mapped.length||
       next.origins.some((origin,index)=>origin.row!==mapped[index].row||origin.column!==mapped[index].column||
         origin.rowSpan!==mapped[index].rowSpan||origin.colSpan!==mapped[index].colSpan))return null;
    const target=next.grid[chosen.row][chosen.column];
    return {rows,target};
  }catch{return null}
}

/** Reattach a move bookmark only to an exact, uniquely compatible adjacent
 * permutation of the entire canonical document, such as Undo or Redo. */
export function remapRichTextTableMoveBookmark(previous,current,bookmark){
  const target=bookmark?.target,{from,to}=bookmark??{};
  if(!validCellAddress(target)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from||
     !Array.isArray(previous?.blocks)||!Array.isArray(current?.blocks)||previous.blocks.length!==current.blocks.length||
     previous.schemaVersion!==current.schemaVersion||previous.type!==current.type)return null;
  try{
    const a=previous.blocks[target.blockIndex],b=current.blocks[target.blockIndex];
    if(a?.type!=='table'||b?.type!=='table'||JSON.stringify(a)===JSON.stringify(b)||
       previous.blocks.some((block,index)=>index!==target.blockIndex&&JSON.stringify(block)!==JSON.stringify(current.blocks[index])))return null;
    const layout=richTextTableGrid(a.rows),selected=layout.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
    if(!selected||!Array.isArray(selected.cell.children)||to>selected.cell.children.reduce((sum,run)=>sum+String(run.text??'').length,0))return null;
    const matches=[];
    for(const action of Object.keys(TABLE_MOVE_ACTIONS)){
      const plan=planTableMove(layout,selected,action);
      if(plan&&JSON.stringify(plan.rows)===JSON.stringify(b.rows))matches.push(physicalTarget(target.blockIndex,plan.target));
    }
    if(!matches.length||matches.some(candidate=>JSON.stringify(candidate)!==JSON.stringify(matches[0])))return null;
    return {...bookmark,target:matches[0]};
  }catch{return null}
}

export function editRichTextTable(documentModel,target,action){
  const document=normalizeRichText(documentModel),blockIndex=target?.blockIndex;
  const table=document.blocks[blockIndex];
  if(!validCellAddress(target)||table?.type!=='table')throw new Error('Előbb helyezd a kurzort egy táblázatcellába.');
  const layout=richTextTableGrid(table.rows);
  const selected=layout.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
  if(!selected)throw new Error('A kiválasztott táblázatcella már nem létezik.');
  if(Object.hasOwn(TABLE_MOVE_ACTIONS,action)){
    const plan=planTableMove(layout,selected,action);
    if(!plan)throw new Error('Ez a sor- vagy oszlopmozgatás nem lehetséges: a táblázat széle vagy egy összevont cella megakadályozza.');
    const changed=JSON.stringify(table.rows)!==JSON.stringify(plan.rows);
    table.rows=plan.rows;
    return {document:normalizeRichText(document),target:physicalTarget(blockIndex,plan.target),preserveSelection:true,changed};
  }
  if(action==='cell-header'||action==='cell-data'||Object.hasOwn(CELL_FORMAT_ALIGNMENTS,action)){
    const cell=selected.cell;
    let changed=false;
    if(action==='cell-header'||action==='cell-data'){
      const header=action==='cell-header';
      changed=cell.header!==header;cell.header=header;
    }else{
      const align=CELL_FORMAT_ALIGNMENTS[action];
      changed=cell.align!==align;
      if(align===undefined)delete cell.align;else cell.align=align;
    }
    // A semantic/visual cell-only edit changes no geometry or content.
    return {document:normalizeRichText(document),target:physicalTarget(blockIndex,selected),preserveSelection:true,changed};
  }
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

/** Plan a rectangle from two explicitly chosen physical cells. A merged cell
 * intersecting but not contained by the rectangle would have to be split:
 * refuse rather than guess, expand the range, or silently change its role. */
function planTableRectangle(documentModel,start,end){
  if(!validCellAddress(start)||!validCellAddress(end)||start.blockIndex!==end.blockIndex)
    throw new Error('A tartomány mindkét sarkát ugyanabban a táblázatban válaszd ki.');
  const table=documentModel?.blocks?.[start.blockIndex];
  if(table?.type!=='table')throw new Error('A kijelölt táblázat már nem létezik.');
  const layout=richTextTableGrid(table.rows);
  const originFor=target=>layout.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
  const a=originFor(start),b=originFor(end);
  if(!a||!b)throw new Error('A kijelölt tartomány egyik cellája már nem létezik.');
  const top=Math.min(a.row,b.row),left=Math.min(a.column,b.column),
    bottom=Math.max(a.row+a.rowSpan,b.row+b.rowSpan),right=Math.max(a.column+a.colSpan,b.column+b.colSpan);
  const selected=completeRectangle(layout,top,left,bottom,right);
  return {layout,selected,cells:layout.origins.filter(o=>selected.has(o)),anchor:layout.grid[top][left],top,left,bottom,right};
}
function completeRectangle(layout,top,left,bottom,right){
  if(top<0||left<0||bottom>layout.height||right>layout.width||bottom<=top||right<=left)
    throw new Error('A vágólap tartománya nem fér bele a meglévő táblázatba.');
  const selected=new Set();
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)selected.add(layout.grid[y][x]);
  // Never expand or split a partially intersected merged origin.
  if([...selected].some(o=>o.row<top||o.column<left||o.row+o.rowSpan>bottom||o.column+o.colSpan>right))
    throw new Error('A tartomány egy összevont cellát csak részben fed le. Válassz teljes cellákat.');
  return selected;
}
function planTableRange(documentModel,start,end){
  const plan=planTableRectangle(documentModel,start,end);
  const {selected,cells,anchor}=plan;
  if(selected.size<2)throw new Error('Válassz legalább két külön cellát az összevonáshoz.');
  if(cells.some(o=>Boolean(o.cell.header)!==Boolean(anchor.cell.header)))
    throw new Error('Fejléc- és adatcellák nem vonhatók össze egy tartományban.');
  if(cells.some(o=>o.cell.align!==anchor.cell.align))
    throw new Error('Csak azonos igazítású cellák vonhatók össze. Előbb egységesítsd az igazítást.');
  return plan;
}

/** Availability is evaluated from the same plan as the transaction itself. */
export function richTextTableRangeState(documentModel,start,end){
  try{
    const plan=planTableRange(documentModel,start,end);
    return {allowed:true,rows:plan.bottom-plan.top,columns:plan.right-plan.left,cells:plan.cells.length,targets:plan.cells.map(origin=>physicalTarget(start.blockIndex,origin))};
  }catch(error){return {allowed:false,reason:error instanceof Error?error.message:String(error)}}
}

/** Clipboard geometry accepts mixed semantic roles and alignments, unlike
 * merge, and can copy a single physical cell (including all its span slots). */
export function richTextTableCopyState(documentModel,start,end){
  try{
    const plan=planTableRectangle(documentModel,start,end);
    return {allowed:true,rows:plan.bottom-plan.top,columns:plan.right-plan.left,cells:plan.cells.length,targets:plan.cells.map(origin=>physicalTarget(start.blockIndex,origin))};
  }catch(error){return {allowed:false,reason:error instanceof Error?error.message:String(error)}}
}

/** A range action uses the exact same complete-rectangle admission as
 * clipboard copy. Mixed roles/alignment are accepted so they can be
 * deliberately unified; partial merged origins are never expanded. */
const RANGE_CELL_ACTIONS=Object.freeze({
  'range-header':{field:'header',value:true},
  'range-data':{field:'header',value:false},
  ...Object.fromEntries(Object.entries(CELL_FORMAT_ALIGNMENTS).map(([action,value])=>[
    action.replace('cell-','range-'),{field:'align',value}
  ])),
  'range-clear':{field:'children',value:null}
});
const needsRangeCellChange=(cell,action)=>{
  const {field,value}=RANGE_CELL_ACTIONS[action];
  if(field==='children')return cell.children.length!==1||cell.children.some(run=>run.text!==''||run.marks?.length||run.styles||run.link);
  return cell[field]!==value;
};
export function richTextTableRangeActionState(documentModel,start,end){
  try{
    const plan=planTableRectangle(documentModel,start,end);
    return Object.fromEntries(Object.keys(RANGE_CELL_ACTIONS).map(action=>[
      action,plan.cells.some(origin=>needsRangeCellChange(origin.cell,action))
    ]));
  }catch{return {}}
}

/** Change only complete physical cells of the selected rectangle, once per
 * origin even when a cell spans multiple logical slots. Header/align edits
 * retain every existing inline run; clear retains the full table structure,
 * cell semantic role and alignment. The result is a detached, canonical
 * single-document transaction, not a series of per-cell history writes. */
export function editRichTextTableRange(documentModel,start,end,action){
  if(!Object.hasOwn(RANGE_CELL_ACTIONS,action))throw new Error('Ismeretlen tartományművelet.');
  const document=normalizeRichText(documentModel),plan=planTableRectangle(document,start,end);
  const {field,value}=RANGE_CELL_ACTIONS[action];
  let changed=false;
  for(const origin of plan.cells){
    if(!needsRangeCellChange(origin.cell,action))continue;
    changed=true;
    if(field==='children')origin.cell.children=emptyCell().children;
    else if(value===undefined)delete origin.cell[field];
    else origin.cell[field]=value;
  }
  return {
    document:normalizeRichText(document),
    target:field==='children'?physicalTarget(start.blockIndex,plan.anchor):{blockIndex:end.blockIndex,rowIndex:end.rowIndex,cellIndex:end.cellIndex},
    preserveSelection:field!=='children',changed
  };
}

function checkedFragment(fragment){
  const document=normalizeRichText(fragment);
  if(document.blocks.length!==1||document.blocks[0].type!=='table')
    throw new Error('Csak egyetlen táblázattartomány helyezhető cellákba.');
  // The clipboard boundary is stricter than recovering an old draft.
  for(const row of document.blocks[0].rows)for(const cell of row.cells)
    for(const run of cell.children)if(run.link)run.link.href=validatedLinkHref(run.link.href);
  return document;
}

/** Row-major physical cell origins are translated into a detached, bounded
 * canonical fragment. No IDs, scope metadata or unrelated content travel. */
export function copyRichTextTableRange(documentModel,start,end){
  const {cells,top,bottom}=planTableRectangle(normalizeRichText(documentModel),start,end);
  const rows=Array.from({length:bottom-top},()=>({cells:[]}));
  for(const origin of cells)rows[origin.row-top].cells.push(origin.cell);
  return checkedFragment({schemaVersion:1,type:'richtext-document',blocks:[{type:'table',rows}]});
}

/** Overlay one rectangular clipboard fragment on a physical destination
 * cell. The existing table never grows or loses any partially-covered span.
 * Plain TSV replaces only inline text in an unmerged rectangle, retaining
 * destination semantic header/alignment metadata; HTML preserves source
 * geometry, cell metadata and inline formatting. */
export function pasteRichTextTableRange(documentModel,target,fragment,{plainText=false}={}){
  if(!validCellAddress(target))throw new Error('Válaszd ki a beillesztés kezdőcelláját.');
  const document=normalizeRichText(documentModel),before=JSON.stringify(document);
  const table=document.blocks[target.blockIndex];
  if(table?.type!=='table')throw new Error('A kijelölt táblázat már nem létezik.');
  const layout=richTextTableGrid(table.rows);
  const destination=layout.origins.find(o=>o.row===target.rowIndex&&o.index===target.cellIndex);
  if(!destination)throw new Error('A beillesztés kezdőcellája már nem létezik.');
  const source=richTextTableGrid(checkedFragment(fragment).blocks[0].rows);
  const top=destination.row,left=destination.column,bottom=top+source.height,right=left+source.width;
  const replaced=completeRectangle(layout,top,left,bottom,right);
  if(plainText&&(source.origins.some(o=>o.rowSpan!==1||o.colSpan!==1)||[...replaced].some(o=>o.rowSpan!==1||o.colSpan!==1)))
    throw new Error('Egyszerű szöveg csak összevonás nélküli cellatartományba illeszthető.');
  const pasted=source.origins.map(origin=>{
    const row=top+origin.row,column=left+origin.column;
    const cell=plainText?{...layout.grid[row][column].cell,children:[{type:'text',text:origin.cell.children.map(run=>run.text).join(''),marks:[]}]}:origin.cell;
    return {...origin,row,column,cell};
  });
  const expected=[...layout.origins.filter(o=>!replaced.has(o)),...pasted].sort((a,b)=>a.row-b.row||a.column-b.column);
  const rows=Array.from({length:layout.height},()=>({cells:[]}));
  for(const origin of expected)rows[origin.row].cells.push(origin.cell);
  const next=richTextTableGrid(rows);
  if(next.width!==layout.width||next.height!==layout.height||next.origins.length!==expected.length||
    next.origins.some((o,i)=>o.row!==expected[i].row||o.column!==expected[i].column||o.rowSpan!==expected[i].rowSpan||o.colSpan!==expected[i].colSpan))
    throw new Error('A beillesztett tartomány érvénytelen cellaelrendezést eredményezne.');
  table.rows=rows;
  const result=normalizeRichText(document);
  return {document:result,target:physicalTarget(target.blockIndex,next.grid[top][left]),changed:JSON.stringify(result)!==before};
}

/** Preview only the local Inspector geometry. These transient data
 * attributes are ignored by the native Rich Text parser and renderer. */
export function previewRichTextTableRange(surface,start,targets=[]){
  if(!surface)return;
  for(const cell of surface.querySelectorAll('[data-richtext-table-range]'))cell.removeAttribute('data-richtext-table-range');
  const first=cellAt(surface,start);
  if(!first)return;
  for(const target of targets)cellAt(surface,target)?.setAttribute('data-richtext-table-range','selected');
  first.setAttribute('data-richtext-table-range','start');
}

/** Merge a complete rectangular range into its top-left cell; all original
 * inline content is preserved in physical row-major order. No hidden HTML,
 * clipboard parsing, or positional expansion beyond the selected rectangle. */
export function mergeRichTextTableRange(documentModel,start,end){
  const document=normalizeRichText(documentModel);
  const {layout,selected,cells,anchor,top,left,bottom,right}=planTableRange(document,start,end);
  const inline=[];
  for(const origin of cells){
    if(!hasText(origin.cell.children))continue;
    if(inline.length)inline.push({type:'text',text:'\n',marks:[]});
    inline.push(...origin.cell.children);
  }
  const rowSpan=bottom-top,colSpan=right-left;
  const {rowSpan:oldRowSpan,colSpan:oldColSpan,...anchorCell}=anchor.cell;
  const merged={row:top,column:left,rowSpan,colSpan,cell:{
    ...anchorCell,children:inline.length?inline:anchorCell.children,
    ...(rowSpan>1?{rowSpan}:{}),...(colSpan>1?{colSpan}:{})
  }};
  const remaining=[...layout.origins.filter(o=>!selected.has(o)),merged].sort((a,b)=>a.row-b.row||a.column-b.column);
  const rows=Array.from({length:layout.height},()=>({cells:[]}));
  for(const origin of remaining)rows[origin.row].cells.push(origin.cell);
  const next=richTextTableGrid(rows);
  if(next.width!==layout.width||next.height!==layout.height||next.origins.length!==remaining.length||
     next.origins.some((o,i)=>o.row!==remaining[i].row||o.column!==remaining[i].column||o.rowSpan!==remaining[i].rowSpan||o.colSpan!==remaining[i].colSpan))
    throw new Error('A tartomány összevonása érvénytelen cellaelrendezést eredményezne.');
  document.blocks[start.blockIndex].rows=rows;
  return {document:normalizeRichText(document),target:physicalTarget(start.blockIndex,next.grid[top][left]),changed:true};
}

/** Size and role admission is shared by the controls and the mutation; the
 * logical slot budget includes every existing table, even merged cells. */
export function richTextTableInsertState(documentModel,blockIndex,options={}){
  try{
    if(!options||typeof options!=='object'||Array.isArray(options))throw new Error('Érvénytelen táblázatbeállítás.');
    const {rows=2,columns=2,headerRow=true}=options;
    if(!Number.isSafeInteger(rows)||rows<1||rows>MAX_RICH_TEXT_TABLE_ROWS)
      throw new Error('A táblázat 1–100 egész számú sort tartalmazhat.');
    if(!Number.isSafeInteger(columns)||columns<1||columns>MAX_RICH_TEXT_TABLE_COLUMNS)
      throw new Error('A táblázat 1–24 egész számú oszlopot tartalmazhat.');
    if(typeof headerRow!=='boolean')throw new Error('Érvénytelen fejléc-beállítás.');
    if(!Number.isSafeInteger(blockIndex)||blockIndex<0||!documentModel?.blocks?.[blockIndex])
      throw new Error('Előbb helyezd a kurzort egy szövegblokkba.');
    let slots=rows*columns;
    for(const block of documentModel.blocks){
      if(block?.type!=='table')continue;
      const {width,height}=richTextTableGrid(block.rows);slots+=width*height;
      if(slots>MAX_RICH_TEXT_TABLE_CELLS)
        throw new Error('A Rich Text legfeljebb 5000 táblázatcellát tartalmazhat. Válassz kisebb méretet.');
    }
    return {allowed:true,rows,columns,headerRow};
  }catch(error){return {allowed:false,reason:error instanceof Error?error.message:String(error)}}
}

/** A new table is inserted *after* the active block, never replacing text.
 * The old 2×2 header-row default remains backward compatible. */
export function insertRichTextTable(documentModel,blockIndex,options={}){
  const document=normalizeRichText(documentModel);
  const shape=richTextTableInsertState(document,blockIndex,options);
  if(!shape.allowed)throw new Error(shape.reason);
  const {rows,columns,headerRow}=shape,index=blockIndex+1;
  document.blocks.splice(index,0,{type:'table',rows:Array.from({length:rows},(_,row)=>({cells:Array.from({length:columns},()=>emptyCell(row===0&&headerRow))}))});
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
      'split-cell':current.rowSpan>1||current.colSpan>1,
      ...Object.fromEntries(Object.keys(TABLE_MOVE_ACTIONS).map(action=>{
        const plan=planTableMove({origins,width,height},current,action);
        return [action,Boolean(plan&&JSON.stringify(plan.rows)!==JSON.stringify(table.rows))];
      })),
      'cell-header':current.cell.header!==true,
      'cell-data':current.cell.header===true,
      ...Object.fromEntries(Object.entries(CELL_FORMAT_ALIGNMENTS).map(([action,align])=>[action,current.cell.align!==align]))
    };
  }catch{return result}
}
