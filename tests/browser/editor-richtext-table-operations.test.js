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
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1366]){
    draft=structuredClone(fixture);published=null;version=1;posts.length=0;
    const page=await browser.newPage({viewport:{width,height:870}});page.setDefaultTimeout(9500);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const openEditor=async()=>{await page.locator(`.node[data-node-id="${nodeId}"]`).waitFor();await page.locator(`.node[data-node-id="${nodeId}"]`).evaluate(node=>node.click());await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));await page.locator('.inspector-tabs button').nth(1).evaluate(button=>button.click());await page.locator('.richtext-editor-surface').waitFor()};
    await page.goto(base+'/editor-v2/index.html');await openEditor();
    const editor=page.locator('.richtext-editor-surface'),canvas=page.locator(`.node[data-node-id="${nodeId}"] > .richtext-content`);
    const action=name=>page.locator(`[data-richtext-table-action="${name}"]`);
    const caret=async(selector,surface=editor)=>surface.evaluate((el,selector)=>{const target=el.querySelector(selector);el.focus();const range=document.createRange();range.selectNodeContents(target);range.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))},selector);
    const click=async name=>{await page.waitForFunction(name=>!document.querySelector(`[data-richtext-table-action="${name}"]`)?.disabled,name);await action(name).click()};
    const matrix=async locator=>locator.evaluate(el=>Array.from(el.rows,row=>Array.from(row.cells,cell=>({text:cell.textContent,rows:cell.rowSpan,columns:cell.colSpan,tag:cell.tagName}))));
    const physicalText=async locator=>(await matrix(locator)).map(row=>row.map(cell=>cell.text));
    const table=()=>editor.locator('table').last(),canvasTable=()=>canvas.locator('table').last();
    await caret('p:first-child');
    await page.getByRole('tab',{name:'Bekezdés'}).click();
    assert.equal(await action('merge-right').isDisabled(),true,'table tools are inactive outside a cell');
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
    const expected=await matrix(table());assert.deepEqual(await matrix(canvasTable()),expected);assert.equal(posts.length,0);
    await page.locator('#save').evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
    assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published,null,'Save never publishes');
    const saved=draft.pages[pageId].nodes[nodeId].props.richText;
    assert.equal(saved.blocks[2].rows[0].cells[0].colSpan,2);assert.equal(saved.blocks[2].rows[1].cells[0].rowSpan,2);
    await page.reload();await openEditor();assert.deepEqual(await matrix(table()),expected);
    await page.locator('#publish').evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
    assert.equal(posts.at(-1).publish,true);
    const live=await browser.newPage({viewport:{width,height:870}});await live.goto(base+'/p/table-controls');
    const output=live.locator('.visual-richtext');await output.waitFor();assert.deepEqual(await matrix(output.locator('table').last()),expected);
    assert.equal(await output.locator('p').first().textContent(),'Unchanged introduction');assert.equal(await output.locator('p').last().textContent(),'Unchanged outro');
    assert.equal(await output.locator('table').count(),2);assert.deepEqual(errors,[]);
    await live.close();await page.close();
  }
});
