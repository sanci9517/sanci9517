/* Native table clipboard bridge: allowlisted model -> detached DOM and
 * quoted TSV; external HTML -> existing bounded Rich Text sanitizer. */
import {normalizeRichText} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {renderRichTextEditor} from './richtext-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {importRichTextClipboard} from './richtext-import.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {richTextTableGrid,MAX_RICH_TEXT_TABLE_ROWS,MAX_RICH_TEXT_TABLE_COLUMNS} from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';
import {parseTableTsv,serializeTableTsv} from './table-tsv.js?v=20261222-res013-font-registry-v2';

const MAX_CLIPBOARD_CHARS=250_000;
const bounded=value=>{
  if(value.length>MAX_CLIPBOARD_CHARS)throw new Error('A vágólap tartalma túl nagy (maximum 250 kB).');
  return value;
};
function tableOnly(fragment){
  const result=normalizeRichText(fragment);
  if(result.blocks.length!==1||result.blocks[0].type!=='table')throw new Error('A vágólapon egyetlen táblázattartománynak kell lennie.');
  return result;
}

/** TSV retains quoted tabs, quotes, hard breaks and blank records. Covered
 * logical slots are empty in text/plain; the HTML representation retains
 * the complete span geometry and safe formatting. */
export function richTextTableClipboardText(fragment){
  const {grid}=richTextTableGrid(tableOnly(fragment).blocks[0].rows);
  return bounded(serializeTableTsv(grid.map((row,y)=>row.map((origin,x)=>
    origin.row===y&&origin.column===x?origin.cell.children.map(run=>run.text).join(''):''))));
}

export function richTextTableClipboardPayload(fragment){
  const normalized=tableOnly(fragment);
  // Bound plain data before constructing a detached DOM; additionally
  // reject excessive run counts that the existing importer would reject.
  const text=richTextTableClipboardText(normalized);
  let runs=0;
  for(const row of normalized.blocks[0].rows)for(const cell of row.cells)
    if((runs+=cell.children.length)>5000)throw new Error('A vágólap legfeljebb 5000 formázott szövegrészt tartalmazhat.');
  const host=document.createElement('div');
  renderRichTextEditor(host,normalized);
  const table=host.firstElementChild;
  if(table?.tagName!=='TABLE')throw new Error('Érvénytelen táblázattartomány.');
  table.removeAttribute('data-rich-block');
  return {html:bounded(table.outerHTML),text};
}

/** This is an explicit table overwrite, not ordinary inline/block paste.
 * Require exactly one sanitized HTML table or one rectangular TSV payload.
 * Never pad ragged input or flatten ambiguous non-table HTML. A single
 * quoted empty cell is valid, an absent clipboard is not. */
export function importRichTextTableClipboard({html='',text='',plainText=false}={}){
  const sourceText=bounded(String(text??''));
  const sourceHtml=plainText?'':bounded(String(html??''));
  if(sourceHtml.trim())return {document:tableOnly(importRichTextClipboard({html:sourceHtml})),plainText:false};
  if(!sourceText.length)throw new Error('A vágólapon nincs beilleszthető táblázatadat.');
  const rows=parseTableTsv(sourceText);
  const width=rows[0]?.length??0;
  if(!width||rows.length>MAX_RICH_TEXT_TABLE_ROWS||width>MAX_RICH_TEXT_TABLE_COLUMNS)
    throw new Error('A vágólap táblázata legfeljebb 100 sort és 24 oszlopot tartalmazhat.');
  if(rows.some(row=>row.length!==width))throw new Error('A vágólap táblázata nem téglalap alakú.');
  const document=tableOnly({schemaVersion:1,type:'richtext-document',blocks:[{
    type:'table',rows:rows.map(row=>({cells:row.map(text=>({header:false,children:[{type:'text',text,marks:[]}]}))}))
  }]});
  return {document,plainText:true};
}
