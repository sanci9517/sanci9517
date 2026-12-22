import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createEditorState} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';

const root=resolve(import.meta.dirname,'../../public');
const cell=(text,header=false,marks=[])=>({header,children:[{type:'text',text,marks}]});
const para=text=>({type:'paragraph',children:[{type:'text',text,marks:[]}]});
const initialText={schemaVersion:1,type:'richtext-document',blocks:[para('Unchanged introduction'),{type:'table',rows:[{cells:[cell('A',true,['bold']),cell('B',true)]},{cells:[cell('C'),cell('D')]}]},para('Unchanged outro')]};

test('Native Rich Text table controls insert, resize, merge, split, undo and publish at mobile and desktop widths',async t=>{
  const state=createEditorState(),pageId=state.document.activePageId;
  execute(state,{type:'element.add',payload:{type:'richtext'}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:initialText}});
  const fixture=structuredClone(state.document);
  let draft=structuredClone(fixture),published=null,version=1;const posts=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,title:'Table controls',slug:'table-controls',content:draft,revision:version,isPublished:Boolean(published),publishedRevisionVersion:published?.revision??0}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,version,parentPageId:null,publishedRevisionId:published?'published':null},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);assert.equal(request.expectedVersion,version);posts.push(request);draft=structuredClone(request.document);version++;draft.revision=version;draft.pages[pageId].revision=version;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'table-controls',title:'Table controls',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+(url.pathname==='/p/table-controls'?'/visual-page.html':url.pathname));
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1366]){
    draft=structuredClone(fixture);published=null;version=1;posts.length=0;
    const page=await browser.newPage({viewport:{width,height:870}});page.setDefaultTimeout(9500);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const openEditor=async()=>{await page.locator(`.node[data-node-id="${nodeId}"]`).waitFor();await page.locator(`.node[data-node-id="${nodeId}"]`).evaluate(node=>node.click());await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));await page.locator('.inspector-tabs button').nth(1).evaluate(button=>button.click());await page.locator('.richtext-editor-surface').waitFor()};
    await page.goto(base+'/editor-v2/index.html');await openEditor();
    const editor=page.locator('.richtext-editor-surface'),canvas=page.locator(`.node[data-node-id="${nodeId}"] > .richtext-content`);
    const action=name=>page.locator(`[data-richtext-table-action="${name}"]`);
    const rangeEditControl=page.getByRole('combobox',{name:'Tartomány szerkesztési művelete'});

    const caret=async(selector,surface=editor)=>surface.evaluate((el,selector)=>{const target=el.querySelector(selector);el.focus();const range=document.createRange();range.selectNodeContents(target);range.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))},selector);
    const click=async name=>{await page.waitForFunction(name=>!document.querySelector(`[data-richtext-table-action="${name}"]`)?.disabled,name);await action(name).click()};
    const matrix=async locator=>locator.evaluate(el=>Array.from(el.rows,row=>Array.from(row.cells,cell=>({text:cell.textContent,rows:cell.rowSpan,columns:cell.colSpan,tag:cell.tagName,align:cell.style.textAlign}))));
    const physicalText=async locator=>(await matrix(locator)).map(row=>row.map(cell=>cell.text));
    const table=()=>editor.locator('table').last(),canvasTable=()=>canvas.locator('table').last();
    await caret('p:first-child');
    await page.getByRole('tab',{name:'Bekezdés'}).click();
    assert.equal(await action('merge-right').isDisabled(),true,'table tools are inactive outside a cell');
    for(const name of ['cell-header','cell-data','cell-align-center','move-row-up','move-row-down','move-column-left','move-column-right'])assert.equal(await action(name).isDisabled(),true);
    await click('insert-table');
    assert.equal(await editor.locator('table').count(),2);
    assert.deepEqual(await physicalText(editor.locator('table').first()),[['',''],['','']]);
    assert.equal(await editor.locator('p').first().textContent(),'Unchanged introduction');
    assert.equal(await editor.locator('p').last().textContent(),'Unchanged outro');
    assert.equal(await editor.evaluate(el=>el.contains(getSelection().anchorNode)&&(getSelection().anchorNode.nodeType===1?getSelection().anchorNode:getSelection().anchorNode.parentElement).closest('th')?.cellIndex),0,'new table restores caret in its first physical cell');
    assert.deepEqual(await matrix(editor.locator('table').first()),await matrix(canvas.locator('table').first()));
    // Undo and redo are a single Page Model operation, not a local browser mutation.
    await page.locator('#undo').evaluate(b=>b.click());assert.equal(await editor.locator('table').count(),1);
    await page.locator('#redo').evaluate(b=>b.click());assert.equal(await editor.locator('table').count(),2);
    await caret('table:first-of-type tr:first-child th:first-child');await click('delete-table');assert.equal(await editor.locator('table').count(),1);
    await page.locator('#undo').evaluate(b=>b.click());assert.equal(await editor.locator('table').count(),2);
    const beforeCross=await matrix(table());
    await editor.evaluate(el=>{el.focus();const cells=el.querySelector('table:last-of-type').rows[0].cells,range=document.createRange();range.setStart(cells[0],0);range.setEnd(cells[1],cells[1].childNodes.length);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))});
    await page.keyboard.press('Backspace');assert.deepEqual(await matrix(table()),beforeCross,'native cross-cell deletion must not damage the table');
    assert.match(await page.locator('.richtext-format-feedback').textContent(),/Több táblázatcellát/);
    assert.equal(await action('merge-right').isDisabled(),true,'cross-cell range is not an exact active cell');
    for(const name of ['cell-header','cell-data','cell-align-center','move-row-up','move-row-down','move-column-left','move-column-right'])assert.equal(await action(name).isDisabled(),true);
    await caret('table:last-of-type tr:first-child th:first-child');
    await click('merge-right');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D']]);
    assert.equal(await table().locator('th').first().getAttribute('colspan'),'2');
    assert.equal(await table().locator('strong').textContent(),'A');
    assert.deepEqual(await matrix(table()),await matrix(canvasTable()));
    await action('split-cell').focus();await action('split-cell').press('Enter');assert.deepEqual(await physicalText(table()),[['A\nB',''],['C','D']]);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D']]);
    // A merged sibling's logical grid coordinates determine column insert/delete.
    await caret('table:last-of-type tr:nth-child(2) td:first-child');await click('insert-column-after');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C','','D']]);
    assert.equal(await table().locator('th').first().getAttribute('colspan'),'3');
    await click('delete-column');assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D']]);
    assert.equal(await table().locator('th').first().getAttribute('colspan'),'2');
    await caret('table:last-of-type tr:nth-child(2) td:first-child');await click('insert-row-after');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D'],['','']]);
    await caret('table:last-of-type tr:nth-child(2) td:first-child');await click('merge-down');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D'],['']]);
    assert.equal(await table().locator('tr').nth(1).locator('td').first().getAttribute('rowspan'),'2');
    // Removing only the covered row retains the merged origin content.
    await caret('table:last-of-type tr:nth-child(3) td:first-child');await click('delete-row');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C','D']]);
    await caret('table:last-of-type tr:nth-child(2) td:first-child');await click('insert-row-after');
    await caret('table:last-of-type tr:nth-child(2) td:first-child');await click('merge-down');
    // Physical-cell keyboard traversal must skip spans, avoid changing the
    // model, and leave the normal browser Tab action at both table edges.
    const bookmark=async(surface=editor)=>surface.evaluate(async el=>{
      const {getRichTextTableCellSelection}=await import('/editor-v2/core/richtext-table-operations.js?v=20261222-res013-font-registry-v3');
      return getRichTextTableCellSelection(el);
    });
    const checkPosition=async(rowIndex,cellIndex,blockIndex=2)=>{
      assert.deepEqual(await bookmark(),{target:{blockIndex,rowIndex,cellIndex},from:0,to:0});
    };
    const beforeNavigation=await matrix(table());
    await caret('table:last-of-type tr:first-child th:first-child');
    await checkPosition(0,0);
    await page.keyboard.press('Tab');await checkPosition(1,0);
    await page.keyboard.press('Tab');await checkPosition(1,1);
    await page.keyboard.press('Tab');await checkPosition(2,0);
    await page.keyboard.press('Shift+Tab');await checkPosition(1,1);
    await page.keyboard.press('Tab');await checkPosition(2,0);
    const observeEdge=()=>editor.evaluate(el=>{
      el.addEventListener('keydown',event=>{window.lastTableTabPrevented=event.defaultPrevented},{once:true});
    });
    await observeEdge();await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>window.lastTableTabPrevented),false,'last-cell Tab is not prevented');
    assert.equal(await editor.evaluate(el=>document.activeElement===el),false,'last-cell Tab does not trap browser focus');
    await caret('table:last-of-type tr:first-child th:first-child');
    await observeEdge();await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(()=>window.lastTableTabPrevented),false,'first-cell Shift+Tab is not prevented');
    assert.equal(await editor.evaluate(el=>document.activeElement===el),false,'first-cell reverse Tab escapes');
    assert.deepEqual(await matrix(table()),beforeNavigation,'keyboard traversal never mutates cells');

    // Empty cells need exact physical identity too. Their flattened text
    // offset is the same as other empty cells and nearby text boundaries.
    await caret('table:first-of-type tr:first-child th:nth-child(2)');
    await click('cell-align-center');
    await checkPosition(0,1,1);
    assert.equal(await editor.locator('table').first().locator('th').nth(1).evaluate(cell=>cell.style.textAlign),'center');
    await click('cell-align-default');await checkPosition(0,1,1);
    assert.equal(await editor.locator('table').first().locator('th').nth(1).evaluate(cell=>cell.style.textAlign),'');

    // Select the whole text of a merged data cell backward. Local offset
    // zero belongs to this cell, not to the previous merged header's end.
    await editor.evaluate(el=>{
      const cell=el.querySelector('table:last-of-type tr:nth-child(2) td:first-child');
      const text=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT).nextNode();
      el.focus();getSelection().setBaseAndExtent(text,text.nodeValue.length,text,0);
      el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    });
    const selectedBookmark={target:{blockIndex:2,rowIndex:1,cellIndex:0},from:0,to:1,backward:true};
    assert.deepEqual(await bookmark(),selectedBookmark);
    assert.equal(await action('cell-data').getAttribute('aria-pressed'),'true');
    assert.equal(await action('cell-data').isDisabled(),true,'already-active data role avoids a no-op history operation');
    await click('cell-header');
    const changedCell=()=>table().locator('tr').nth(1).locator('th').first();
    assert.equal(await changedCell().textContent(),'C');
    assert.equal(await changedCell().getAttribute('rowspan'),'2');
    assert.equal(await action('cell-header').getAttribute('aria-pressed'),'true');
    assert.equal(await action('cell-header').isDisabled(),true);
    assert.deepEqual(await bookmark(),selectedBookmark,'role conversion preserves exact backward selection');
    await click('cell-data');
    assert.equal(await table().locator('tr').nth(1).locator('td').first().textContent(),'C');
    assert.deepEqual(await bookmark(),selectedBookmark,'restoring data-cell semantics keeps the same range');
    await click('cell-header');
    await action('cell-align-center').focus();await action('cell-align-center').press('Enter');
    assert.equal(await changedCell().evaluate(cell=>cell.style.textAlign),'center');
    assert.equal(await action('cell-align-center').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await bookmark(),selectedBookmark,'keyboard formatting retains selection in the same cell');
    await click('cell-align-default');
    assert.equal(await changedCell().evaluate(cell=>cell.style.textAlign),'');
    assert.deepEqual(await bookmark(),selectedBookmark);
    await click('cell-align-right');
    assert.equal(await changedCell().evaluate(cell=>cell.style.textAlign),'right');
    assert.deepEqual(await bookmark(),selectedBookmark);
    await page.locator('#undo').evaluate(b=>b.click());
    await page.waitForFunction(()=>document.querySelector('.richtext-editor-surface table:last-of-type tr:nth-child(2) th')?.style.textAlign==='');
    assert.equal(await changedCell().getAttribute('rowspan'),'2');
    const waitForRestoredCell=()=>page.waitForFunction(()=>{
      const select=getSelection(),cell=document.querySelector('.richtext-editor-surface table:last-of-type tr:nth-child(2) th');
      return Boolean(cell&&select?.toString()==='C'&&cell.contains(select.anchorNode)&&cell.contains(select.focusNode));
    });
    await waitForRestoredCell();
    assert.deepEqual(await bookmark(),selectedBookmark,'Undo preserves the exact backward range for metadata-only history');
    await page.locator('#redo').evaluate(b=>b.click());
    await page.waitForFunction(()=>document.querySelector('.richtext-editor-surface table:last-of-type tr:nth-child(2) th')?.style.textAlign==='right');
    await waitForRestoredCell();
    assert.deepEqual(await bookmark(),selectedBookmark);
    // Move the selected merged cell's logical column, keeping the header
    // spanning both columns, its row span, semantic style, and backward range.
    const beforeMove=await matrix(table());
    assert.equal(await action('move-row-up').isDisabled(),true,'a row swap that would split the rowspan is unavailable');
    assert.equal(await action('move-column-left').isDisabled(),true,'the first column has no left neighbor');
    await click('move-column-right');
    const movedColumnBookmark={...selectedBookmark,target:{blockIndex:2,rowIndex:1,cellIndex:1}};
    assert.deepEqual(await physicalText(table()),[['A\nB'],['D','C'],['']]);
    assert.equal(await changedCell().getAttribute('rowspan'),'2');
    assert.equal(await changedCell().evaluate(cell=>cell.style.textAlign),'right');
    assert.equal(await table().locator('th').first().getAttribute('colspan'),'2');
    assert.deepEqual(await bookmark(),movedColumnBookmark);
    const movedColumnMatrix=await matrix(table());
    assert.deepEqual(await matrix(canvasTable()),movedColumnMatrix);
    await page.locator('#undo').evaluate(b=>b.click());await waitForRestoredCell();
    assert.deepEqual(await matrix(table()),beforeMove);
    assert.deepEqual(await bookmark(),selectedBookmark,'Undo follows the moved physical cell, not the original index');
    await page.locator('#redo').evaluate(b=>b.click());await waitForRestoredCell();
    assert.deepEqual(await matrix(table()),movedColumnMatrix);
    assert.deepEqual(await bookmark(),movedColumnBookmark,'Redo follows the same backward cell selection');
    await click('move-column-left');
    assert.deepEqual(await matrix(table()),beforeMove);
    assert.deepEqual(await bookmark(),selectedBookmark);
    // A row move wholly inside the selected cell's covered rows is valid:
    // only its neighboring logical slots change, not the merged origin.
    await click('move-row-down');
    assert.deepEqual(await physicalText(table()),[['A\nB'],['C',''],['D']]);
    assert.deepEqual(await bookmark(),selectedBookmark);
    const movedRowMatrix=await matrix(table());
    await page.locator('#undo').evaluate(b=>b.click());await waitForRestoredCell();
    assert.deepEqual(await matrix(table()),beforeMove);
    assert.deepEqual(await bookmark(),selectedBookmark);
    await page.locator('#redo').evaluate(b=>b.click());await waitForRestoredCell();
    assert.deepEqual(await matrix(table()),movedRowMatrix);
    assert.deepEqual(await bookmark(),selectedBookmark);
    // Replace the earlier default insertion with a custom-size data table.
    // The full rectangular selection is explicit and orthogonal to native
    // text selection; it must not write any revision until Save.
    await caret('table:first-of-type tr:first-child th:first-child');await click('delete-table');
    await caret('p:first-child');
    const rowsInput=page.getByRole('spinbutton',{name:'Táblázat sorainak száma'});
    const columnsInput=page.getByRole('spinbutton',{name:'Táblázat oszlopainak száma'});
    const headerInput=page.getByRole('checkbox',{name:'Az első sor fejléc'});
    await rowsInput.fill('0');assert.equal(await action('insert-table').isDisabled(),true);
    await rowsInput.fill('3');await columnsInput.fill('25');assert.equal(await action('insert-table').isDisabled(),true);
    await columnsInput.fill('4');await headerInput.uncheck();
    await click('insert-table');
    const firstTable=()=>editor.locator('table').first(),firstCanvasTable=()=>canvas.locator('table').first();
    assert.deepEqual((await matrix(firstTable())).map(row=>row.map(cell=>cell.tag)),Array.from({length:3},()=>Array(4).fill('TD')));
    assert.deepEqual(await matrix(firstTable()),await matrix(firstCanvasTable()));
    await caret('table:first-of-type tr:first-child td:first-child');await click('range-start');
    assert.equal(await action('range-start').getAttribute('aria-pressed'),'true');
    assert.equal(await editor.locator('[data-richtext-table-range="start"]').count(),1);
    // A cross-table endpoint is rejected; cancellation is only UI state.
    await caret('table:last-of-type tr:first-child th:first-child');
    assert.equal(await action('merge-range').isDisabled(),true);
    assert.equal(await rangeEditControl.isDisabled(),true,'cross-table selection cannot be formatted');
    assert.equal(await action('range-edit').isDisabled(),true);
    await click('range-cancel');
    assert.equal(await editor.locator('[data-richtext-table-range]').count(),0);
    // Dirty text makes a saved range stale. Never merge against that old
    // geometry even when the selected physical indices still exist.
    await caret('table:first-of-type tr:first-child td:first-child');await click('range-start');
    await page.keyboard.insertText('Q');
    await page.waitForFunction(()=>document.querySelector('[data-richtext-table-action="range-start"]')?.getAttribute('aria-pressed')==='false');
    assert.equal(await action('merge-range').isDisabled(),true);
    assert.equal(await rangeEditControl.isDisabled(),true,'typing invalidates the range operation');
    assert.equal(await action('range-edit').isDisabled(),true);
    assert.equal(await firstTable().locator('td').first().textContent(),'Q');
    await caret('table:first-of-type tr:last-child td:last-child');await page.keyboard.insertText('Z');
    await page.waitForFunction(()=>document.querySelector('.richtext-editor-surface table:first-of-type tr:last-child td:last-child')?.textContent==='Z');
    const beforeRange=await matrix(firstTable());
    // Start at the bottom right via keyboard and end at the top left.
    await caret('table:first-of-type tr:last-child td:last-child');
    await action('range-start').focus();await action('range-start').press('Enter');
    await caret('table:first-of-type tr:first-child td:first-child');
    await page.waitForFunction(()=>!document.querySelector('[data-richtext-table-action="merge-range"]')?.disabled);
    assert.equal(await editor.locator('[data-richtext-table-range]').count(),12);
    assert.equal(await canvas.locator('[data-richtext-table-range]').count(),0);
    assert.match(await page.locator('.richtext-table-range-feedback').textContent(),/3 × 4, 12 cella/);
    assert.equal(await rangeEditControl.isDisabled(),false);
    // Bulk alignment through keyboard activation is a single native command.
    await rangeEditControl.selectOption('range-align-center');
    await action('range-edit').focus();await action('range-edit').press('Enter');
    const alignedRange=beforeRange.map(row=>row.map(cell=>({...cell,align:'center'})));
    assert.deepEqual(await matrix(firstTable()),alignedRange);
    assert.deepEqual(await matrix(firstCanvasTable()),alignedRange);
    assert.equal(await editor.locator('[data-richtext-table-range]').count(),0);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforeRange);
    await page.locator('#redo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),alignedRange);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforeRange);
    const selectFirstRange=async()=>{
      await caret('table:first-of-type tr:last-child td:last-child');await click('range-start');
      await caret('table:first-of-type tr:first-child td:first-child');
    };
    await selectFirstRange();await rangeEditControl.selectOption('range-clear');
    page.once('dialog',async dialog=>{assert.match(dialog.message(),/12 cella/);await dialog.dismiss()});
    await click('range-edit');assert.deepEqual(await matrix(firstTable()),beforeRange,'cancellation does not mutate');
    assert.equal(await action('range-start').getAttribute('aria-pressed'),'true');
    page.once('dialog',dialog=>dialog.accept());await click('range-edit');
    const clearedRange=beforeRange.map(row=>row.map(cell=>({...cell,text:''})));
    assert.deepEqual(await matrix(firstTable()),clearedRange);
    assert.deepEqual(await matrix(firstCanvasTable()),clearedRange);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforeRange);
    await page.locator('#redo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),clearedRange);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforeRange);
    await selectFirstRange();
    await click('merge-range');
    const mergedRange=await matrix(firstTable());
    assert.deepEqual(await physicalText(firstTable()),[['Q\nZ'],[],[]]);
    assert.deepEqual(mergedRange[0][0],{text:'Q\nZ',rows:3,columns:4,tag:'TD',align:''});
    assert.equal(await editor.locator('[data-richtext-table-range]').count(),0);
    assert.deepEqual(await matrix(firstCanvasTable()),mergedRange);
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforeRange);
    await page.locator('#redo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),mergedRange);
    // Clipboard range copy accepts mixed roles and existing complete spans;
    // merge still refuses that same selection. Test both a native copy event
    // and the toolbar's ClipboardItem path (stub only the OS write boundary).
    const expected=await matrix(table());
    const selectSourceRange=async()=>{
      await caret('table:last-of-type tr:first-child th:first-child');await click('range-start');
      await caret('table:last-of-type tr:last-child td:first-child');
    };
    // This rectangle ends before the merged vertical origin finishes.
    await caret('table:last-of-type tr:first-child th:first-child');await click('range-start');
    await caret('table:last-of-type tr:nth-child(2) td:last-child');
    assert.equal(await rangeEditControl.isDisabled(),true);
    assert.equal(await action('range-edit').isDisabled(),true);
    assert.match(await page.locator('.richtext-table-range-feedback').textContent(),/részben/);
    await click('range-cancel');
    await selectSourceRange();
    await rangeEditControl.selectOption('range-header');await click('range-edit');
    const allHeaders=expected.map(row=>row.map(cell=>({...cell,tag:'TH'})));
    assert.deepEqual(await matrix(table()),allHeaders,'mixed roles can be unified without loss of spans or text');
    assert.deepEqual(await matrix(canvasTable()),allHeaders);
    assert.equal(await table().locator('strong').textContent(),'A');
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(table()),expected);
    await selectSourceRange();
    assert.equal(await action('range-copy').isDisabled(),false);
    assert.equal(await action('merge-range').isDisabled(),true);
    assert.match(await page.locator('.richtext-table-range-feedback').textContent(),/3 × 2/);
    const copied=await editor.evaluate(el=>{
      const data=new DataTransfer(),event=new ClipboardEvent('copy',{bubbles:true,cancelable:true,clipboardData:data});
      el.dispatchEvent(event);return {prevented:event.defaultPrevented,html:data.getData('text/html'),text:data.getData('text/plain')};
    });
    assert.equal(copied.prevented,true);
    assert.match(copied.html,/colspan="2"/);
    assert.match(copied.html,/rowspan="2"/);
    assert.match(copied.html,/<strong>/);
    assert.match(copied.html,/text-align: right/);
    assert.match(copied.text,/"A\nB"/);
    assert.doesNotMatch(copied.html,/data-richtext-table-range|data-rich-block|Unchanged introduction/);
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{
        window.copiedToolbar={html:await (await items[0].getType('text/html')).text(),text:await (await items[0].getType('text/plain')).text()};
      }}});
    });
    await click('range-copy');await page.waitForFunction(()=>Boolean(window.copiedToolbar));
    assert.deepEqual(await page.evaluate(()=>window.copiedToolbar),{html:copied.html,text:copied.text});
    await page.evaluate(()=>delete navigator.clipboard);
    assert.deepEqual(await matrix(table()),expected,'copy does not change content');
    const pasteRange=async({html='',text=''})=>editor.evaluate((el,{html,text})=>{
      const data=new DataTransfer();if(html)data.setData('text/html',html);if(text)data.setData('text/plain',text);
      const event=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data});
      el.dispatchEvent(event);return event.defaultPrevented;
    },{html,text});
    // The destination is currently one 3×4 merged origin. A 3×2 overwrite
    // would silently split it: explicitly refuse with unchanged content.
    await caret('table:first-of-type tr:first-child td:first-child');await click('range-paste');
    assert.equal(await action('range-paste').getAttribute('aria-pressed'),'true');
    assert.equal(await pasteRange(copied),true);
    assert.match(await page.locator('.richtext-table-clipboard-feedback').textContent(),/részben/);
    assert.deepEqual(await matrix(firstTable()),mergedRange);
    await click('split-cell');
    const beforePaste=await matrix(firstTable());
    // Moving the caret after arming rejects the operation, rather than
    // overwriting the old cell or falling back to an ordinary block paste.
    await caret('table:first-of-type tr:first-child td:first-child');await click('range-paste');
    await caret('table:first-of-type tr:first-child td:nth-child(2)');
    assert.equal(await pasteRange(copied),true);
    assert.match(await page.locator('.richtext-table-clipboard-feedback').textContent(),/megváltozott/);
    assert.deepEqual(await matrix(firstTable()),beforePaste);
    await caret('table:first-of-type tr:first-child td:first-child');await click('range-paste');
    assert.equal(await pasteRange(copied),true);
    const richPasted=await matrix(firstTable());
    const empty={text:'',rows:1,columns:1,tag:'TD',align:''};
    assert.deepEqual(richPasted,expected.map(row=>[...row,empty,empty]));
    assert.deepEqual(await matrix(firstCanvasTable()),richPasted);
    assert.deepEqual(await matrix(table()),expected,'source is unchanged');
    assert.deepEqual(await bookmark(),{target:{blockIndex:1,rowIndex:0,cellIndex:0},from:0,to:0});
    assert.equal(await firstTable().locator('strong').textContent(),'A');
    await page.locator('#undo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),beforePaste);
    await page.locator('#redo').evaluate(b=>b.click());assert.deepEqual(await matrix(firstTable()),richPasted);
    // TSV fills only the existing unmerged region and retains cell roles.
    await caret('table:first-of-type tr:first-child td:first-of-type');await click('range-paste');
    assert.equal(await pasteRange({text:'One\t"Two\nlines"'}),true);
    assert.deepEqual((await physicalText(firstTable()))[0],['A\nB','One','Two\nlines']);
    // Sanitize external HTML before overlay; do not execute or persist links,
    // scripts, handlers, or other unsupported content. Reject mixed blocks.
    await caret('table:first-of-type tr:nth-child(2) td:last-child');await click('range-paste');
    const beforeBad=await matrix(firstTable());
    await pasteRange({html:'<p>Not a table</p><table><tr><td>Unsafe shape</td></tr></table>'});
    assert.deepEqual(await matrix(firstTable()),beforeBad);
    assert.match(await page.locator('.richtext-table-clipboard-feedback').textContent(),/egyetlen táblázat/);
    await click('range-paste');
    await pasteRange({html:'<table><tr><td><a href="javascript:alert(1)" onclick="window.unsafeClipboard=true">Safe</a><script>window.unsafeClipboard=true</script></td></tr></table>'});
    assert.equal(await firstTable().locator('tr').nth(1).locator('td').last().textContent(),'Safe');
    assert.equal(await firstTable().locator('a,script,[onclick]').count(),0);
    assert.equal(await page.evaluate(()=>Boolean(window.unsafeClipboard)),false);
    // Persist one bulk format applied to complete destination cells.
    await caret('table:first-of-type tr:nth-child(2) td:last-child');await click('range-start');
    await caret('table:first-of-type tr:last-child td:last-child');
    await rangeEditControl.selectOption('range-align-center');await click('range-edit');
    const clipboardExpected=await matrix(firstTable());
    assert.equal(clipboardExpected[1].at(-1).align,'center');
    assert.equal(clipboardExpected[2].at(-1).align,'center');
    assert.deepEqual(await matrix(firstCanvasTable()),clipboardExpected);
    assert.deepEqual(await matrix(canvasTable()),expected);assert.equal(posts.length,0);
    await page.locator('#save').evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
    assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published,null,'Save never publishes');
    const saved=draft.pages[pageId].nodes[nodeId].props.richText;
    assert.equal(saved.blocks[1].rows[0].cells[0].colSpan,2);
    assert.equal(saved.blocks[1].rows[0].cells[0].header,true);
    assert.equal(saved.blocks[1].rows[0].cells[0].children.map(run=>run.text).join(''),'A\nB');
    assert.equal(saved.blocks[1].rows[1].cells[0].rowSpan,2);
    assert.equal(saved.blocks[1].rows[1].cells[0].align,'right');
    assert.deepEqual(saved.blocks[1].rows[0].cells[0].children[0],{type:'text',text:'A',marks:['bold']});
    assert.equal(saved.blocks[1].rows[0].cells[2].children[0].text,'Two\nlines');
    assert.equal(saved.blocks[1].rows[1].cells.at(-1).align,'center');
    assert.equal(saved.blocks[1].rows[2].cells.at(-1).align,'center');
    assert.equal(saved.blocks[2].rows[0].cells[0].colSpan,2);assert.equal(saved.blocks[2].rows[1].cells[0].rowSpan,2);
    assert.equal(saved.blocks[2].rows[1].cells[0].header,true);
    assert.equal(saved.blocks[2].rows[1].cells[0].align,'right');
    assert.deepEqual(saved.blocks[2].rows[1].cells[0].children,[{type:'text',text:'C',marks:[]}]);
    await page.reload();await openEditor();assert.deepEqual(await matrix(table()),expected);assert.deepEqual(await matrix(firstTable()),clipboardExpected);
    await page.locator('#publish').evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
    assert.equal(posts.at(-1).publish,true);
    const live=await browser.newPage({viewport:{width,height:870}});await live.goto(base+'/p/table-controls');
    const output=live.locator('.visual-richtext');await output.waitFor();assert.deepEqual(await matrix(output.locator('table').last()),expected);assert.deepEqual(await matrix(output.locator('table').first()),clipboardExpected);assert.equal(await output.locator('[data-richtext-table-range]').count(),0);
    assert.equal(await output.locator('p').first().textContent(),'Unchanged introduction');assert.equal(await output.locator('p').last().textContent(),'Unchanged outro');
    assert.equal(await output.locator('table').count(),2);
    // Desktop canvas inline editing uses the exact same physical traversal;
    // keyboard-only navigation after publication must not write a revision.
    if(width===1366){
      const writes=posts.length;
      await page.locator(`.node[data-node-id="${nodeId}"] .canvas-edit-richtext:not(.canvas-format-richtext)`).evaluate(button=>button.click());
      const direct=page.locator(`.node[data-node-id="${nodeId}"] .richtext-inline-surface`);await direct.waitFor();
      await caret('table:last-of-type tr:first-child th:first-child',direct);
      await page.keyboard.press('Tab');
      assert.deepEqual(await bookmark(direct),{target:{blockIndex:2,rowIndex:1,cellIndex:0},from:0,to:0});
      await page.keyboard.press('Shift+Tab');
      assert.deepEqual(await bookmark(direct),{target:{blockIndex:2,rowIndex:0,cellIndex:0},from:0,to:0});
      assert.deepEqual(await matrix(direct.locator('table').last()),expected);
      assert.equal(posts.length,writes);
    }
    assert.deepEqual(errors,[]);
    await live.close();await page.close();
  }
});
