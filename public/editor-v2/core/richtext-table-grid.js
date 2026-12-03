/* Native Rich Text table geometry. Like ProseMirror Tables' MIT TableMap,
 * one origin represents every covered slot; bounded dimensions and strict
 * rectangular validation avoid browser-dependent table repair/data shifts. */
export const MAX_RICH_TEXT_TABLE_ROWS=100;
export const MAX_RICH_TEXT_TABLE_COLUMNS=24;
export const MAX_RICH_TEXT_TABLE_CELLS=5000;

function span(value,maximum){
  if(value===undefined)return 1;
  if(!Number.isSafeInteger(value)||value<1||value>maximum)throw new Error('Érvénytelen táblázatcella-összevonás (rowSpan/colSpan).');
  return value;
}

export function richTextTableGrid(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>MAX_RICH_TEXT_TABLE_ROWS)throw new Error('A táblázat 1–100 sort tartalmazhat (legfeljebb 100 sort).');
  const height=rows.length,grid=Array.from({length:height},()=>Array(MAX_RICH_TEXT_TABLE_COLUMNS).fill(null));
  const origins=[];let width=0;
  for(let row=0;row<height;row++){
    const cells=rows[row]?.cells;
    if(!Array.isArray(cells)||cells.length>MAX_RICH_TEXT_TABLE_COLUMNS)throw new Error('A táblázat legfeljebb 24 oszlopot tartalmazhat.');
    let column=0;
    for(let index=0;index<cells.length;index++){
      const cell=cells[index];
      if(!cell||typeof cell!=='object'||Array.isArray(cell))throw new Error('Érvénytelen táblázatcella.');
      const rowSpan=span(cell.rowSpan,MAX_RICH_TEXT_TABLE_ROWS),colSpan=span(cell.colSpan,MAX_RICH_TEXT_TABLE_COLUMNS);
      while(column<MAX_RICH_TEXT_TABLE_COLUMNS&&grid[row][column])column++;
      if(column+colSpan>MAX_RICH_TEXT_TABLE_COLUMNS)throw new Error('A táblázat legfeljebb 24 oszlopot tartalmazhat.');
      if(row+rowSpan>height)throw new Error('A cella összevonása túlnyúlik a táblázat utolsó során.');
      const origin={row,column,index,rowSpan,colSpan,cell};
      for(let y=row;y<row+rowSpan;y++)for(let x=column;x<column+colSpan;x++){
        if(grid[y][x])throw new Error('A táblázat összevont cellái átfedik egymást.');
        grid[y][x]=origin;
      }
      origins.push(origin);column+=colSpan;width=Math.max(width,column);
    }
  }
  if(!width||grid.some(row=>row.slice(0,width).some(cell=>!cell)))throw new Error('A táblázat nem téglalap alakú: hiányzó cellák.');
  return {height,width,grid:grid.map(row=>row.slice(0,width)),origins};
}

function htmlSpan(cell,attribute,maximum,zeroAllowed=false){
  const raw=cell.getAttribute(attribute);
  if(raw===null)return 1;
  // DOM .rowSpan/.colSpan silently coerce invalid, huge, and zero values.
  // Validate raw authoring tokens before interpreting HTML's rowspan=0.
  if(!/^\d+$/.test(raw.trim()))throw new Error('Érvénytelen táblázatcella-összevonás (rowspan/colspan).');
  const value=Number(raw);
  if(!Number.isSafeInteger(value)||value<0||(!zeroAllowed&&value===0))throw new Error('Érvénytelen táblázatcella-összevonás (rowspan/colspan).');
  if(value>maximum)throw new Error(attribute==='rowspan'?'A táblázat legfeljebb 100 sort tartalmazhat.':'A táblázat legfeljebb 24 oszlopot tartalmazhat.');
  return value;
}

/** Read only direct table rows; HTML rowspan=0 ends at its own row group. */
export function readRichTextTableRows(table,readCell){
  if(table.querySelector('table'))throw new Error('Egymásba ágyazott táblázatok nem támogatottak.');
  if(table.rows.length>MAX_RICH_TEXT_TABLE_ROWS)throw new Error('A táblázat legfeljebb 100 sort tartalmazhat.');
  const sourceRows=Array.from(table.rows);
  const rows=sourceRows.map((row,rowIndex)=>{
    let groupEnd=rowIndex+1;
    while(groupEnd<sourceRows.length&&sourceRows[groupEnd].parentElement===row.parentElement)groupEnd++;
    if(row.cells.length>MAX_RICH_TEXT_TABLE_COLUMNS)throw new Error('A táblázat legfeljebb 24 oszlopot tartalmazhat.');
    return {cells:Array.from(row.cells,cell=>{
      const rawSpan=htmlSpan(cell,'rowspan',MAX_RICH_TEXT_TABLE_ROWS,true),rowSpan=rawSpan===0?groupEnd-rowIndex:rawSpan;
      const colSpan=htmlSpan(cell,'colspan',MAX_RICH_TEXT_TABLE_COLUMNS);
      if(rowSpan>groupEnd-rowIndex)throw new Error('A cella összevonása túlnyúlik a táblázat sorcsoportján.');
      return {...readCell(cell,row),...(rowSpan>1?{rowSpan}:{}),...(colSpan>1?{colSpan}:{})};
    })};
  });
  const grid=richTextTableGrid(rows);
  return {rows,grid};
}

/** Geometry-only validation so unsafe spans cannot enter the server even in
 * recoverable drafts. Old non-table rich text values remain recoverable. */
export function validateRichTextTables(value){
  if(!Array.isArray(value?.blocks))return;
  let slots=0;
  for(const block of value.blocks){
    if(block?.type!=='table')continue;
    const {width,height}=richTextTableGrid(block.rows);
    slots+=width*height;
    if(slots>MAX_RICH_TEXT_TABLE_CELLS)throw new Error('A Rich Text legfeljebb 5000 táblázatcellát tartalmazhat.');
  }
}
