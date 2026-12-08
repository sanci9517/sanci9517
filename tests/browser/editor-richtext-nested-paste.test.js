import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const root=resolve(import.meta.dirname,'../../public');

test('Rich Text paste stays inside LI/TD, rejects cross-cell replacement and preserves published parity',async t=>{
  const state=createEditorState(createDocument()),pageId=state.document.activePageId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT,parentId:state.document.pages[pageId].rootId}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:{
    schemaVersion:1,type:'richtext-document',blocks:[
      {type:'bulleted-list',items:[
        [{type:'text',text:'Alpha',marks:[]}],
        [{type:'text',text:'Beta',marks:[]}],
        [{type:'text',text:'Gamma',marks:['italic'],styles:{color:'#12345680'},link:{href:'/p/old'}}]
      ]},
      {type:'table',rows:[{cells:[
        {header:true,align:'center',children:[{type:'text',text:'Head',marks:[]}]},
        {header:false,align:'right',children:[{type:'text',text:'Cell',marks:[]}]}
      ]}]},
      {type:'paragraph',children:[{type:'text',text:'Outro',marks:[]}]}
    ]
  }}});
  const fixture=structuredClone(state.document);
  let draft=structuredClone(fixture),published=null,version=1;const posts=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,title:'Nested paste',slug:'nested-paste',content:draft,revision:version,isPublished:Boolean(published)}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,version,publishedRevisionId:published?'published':null},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);assert.equal(request.expectedVersion,version,'Save must use the latest loaded server revision');posts.push(request);draft=structuredClone(request.document);version++;draft.revision=version;draft.pages[pageId].revision=version;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'test-revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'nested-paste',title:'Nested paste',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const asset=url.pathname==='/p/nested-paste'?'/visual-page.html':url.pathname;
    const file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1366]){
    draft=structuredClone(fixture);published=null;version=1;posts.length=0;
    const page=await browser.newPage({viewport:{width,height:870}});
    page.setDefaultTimeout(9500);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'/editor-v2/index.html');
    await page.locator(`.node[data-node-id="${nodeId}"]`).waitFor();
    await page.locator(`.node[data-node-id="${nodeId}"]`).evaluate(node=>node.click());
    await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));
    await page.locator('.inspector-tabs button').nth(1).evaluate(button=>button.click());
    const editor=page.locator('.richtext-editor-surface');await editor.waitFor();

    const dispatchPaste=async(startSelector,startOffset,endSelector,endOffset,html,text)=>{
      return editor.evaluate((el,{startSelector,startOffset,endSelector,endOffset,html,text})=>{
        const startEl=el.querySelector(startSelector),endEl=el.querySelector(endSelector);
        const start=document.createTreeWalker(startEl,NodeFilter.SHOW_TEXT).nextNode();
        const end=document.createTreeWalker(endEl,NodeFilter.SHOW_TEXT).nextNode();
        el.focus();
        const range=document.createRange();range.setStart(start,startOffset);range.setEnd(end,endOffset);
        const selected=window.getSelection();selected.removeAllRanges();selected.addRange(range);
        const data=new DataTransfer();data.setData('text/html',html);data.setData('text/plain',text);
        const before=el.innerHTML;
        el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
        return {before,after:el.innerHTML,selected:selected.toString()};
      },{startSelector,startOffset,endSelector,endOffset,html,text});
    };

    // A Word-like inline formatting selection affects just one LI.
    await dispatchPaste('ul li:nth-child(2)',1,'ul li:nth-child(2)',3,
      '<p><a href="/p/inserted"><strong>NEW</strong></a></p>','NEW');
    assert.deepEqual(await editor.locator('ul > li').allTextContents(),['Alpha','BNEWa','Gamma']);
    assert.equal(await editor.locator('ul li:nth-child(2) a strong').textContent(),'NEW');
    assert.equal(await editor.locator('ul').count(),1,'never insert another list inside an LI');
    const canvas=page.locator(`.node[data-node-id="${nodeId}"] .richtext-content`).first();
    assert.deepEqual(await canvas.locator('ul > li').allTextContents(),['Alpha','BNEWa','Gamma']);
    assert.equal(await canvas.locator('ul li:nth-child(2) a').getAttribute('href'),'/p/inserted');

    // Pasting into an existing linked, styled run must split the surrounding
    // link instead of creating nested anchors or inheriting italic/color.
    // Put ordinary typing and the following paste in the same JS task so
    // a timing delay can never accidentally pass the distinct Undo test.
    const inputTypes=await editor.evaluate(el=>{
      const native=window.getSelection();
      const select=(target,from,to)=>{
        const text=document.createTreeWalker(target,NodeFilter.SHOW_TEXT).nextNode();
        const range=document.createRange();range.setStart(text,from);range.setEnd(text,to);
        native.removeAllRanges();native.addRange(range);
      };
      const events=[],record=event=>events.push(event.inputType);el.addEventListener('input',record);
      try{
        el.focus();select(el.querySelector('ul li:first-child'),5,5);
        document.execCommand('insertText',false,'!');
        select(el.querySelector('ul li:nth-child(3) a'),1,3);
        const data=new DataTransfer();
        data.setData('text/html','<p>plain<a href="/p/new"><u>NEW</u></a></p>');
        data.setData('text/plain','plainNEW');
        el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
        return events;
      }finally{el.removeEventListener('input',record)}
    });
    assert.ok(inputTypes.includes('insertText'));
    assert.equal(inputTypes.filter(type=>type==='insertFromPaste').length,1,'sanitize + splice emits exactly one semantic paste input');
    const pastedLi=editor.locator('ul li:nth-child(3)');
    const assertSplicedLi=async li=>{
      assert.equal(await li.textContent(),'GplainNEWma');
      assert.deepEqual(await li.locator('a').evaluateAll(anchors=>anchors.map(a=>[a.getAttribute('href'),a.textContent])),[
        ['/p/old','G'],['/p/new','NEW'],['/p/old','ma']
      ]);
      assert.equal(await li.locator('a a').count(),0,'nested anchor markup is never created');
      assert.deepEqual(await li.locator('em').allTextContents(),['G','ma'],'incoming plain and linked content never inherits the destination italic mark');
      assert.equal(await li.locator('a[href="/p/new"] u').textContent(),'NEW');
      assert.equal(await li.locator('a[href="/p/old"] span').first().evaluate(async el=>{
        const {normalizeRichTextCssColor}=await import('/editor-v2/core/richtext-engine.js?v=20261203-editor-pro-authoring-v1');
        return normalizeRichTextCssColor(el.style.color);
      }),'#12345680');
    };
    await assertSplicedLi(pastedLi);
    await assertSplicedLi(canvas.locator('ul li:nth-child(3)'));
    assert.equal(await editor.evaluate(el=>{
      const sel=window.getSelection(),anchor=sel.anchorNode;
      const element=anchor?.nodeType===Node.ELEMENT_NODE?anchor:anchor?.parentElement;
      return sel.isCollapsed&&element?.closest('li')===el.querySelector('ul li:nth-child(3)')&&!element.closest('a');
    }),true,'caret remains inside the list item, outside the pasted anchor');
    await page.locator('#undo').evaluate(button=>button.click());
    await editor.waitFor();
    assert.deepEqual(await editor.locator('ul > li').allTextContents(),['Alpha!','BNEWa','Gamma'],
      'one Undo reverses only the last paste, retaining immediately preceding ordinary typing');
    assert.equal(await editor.locator('ul li:nth-child(3) a').getAttribute('href'),'/p/old');
    await page.locator('#redo').evaluate(button=>button.click());
    await editor.waitFor();await assertSplicedLi(editor.locator('ul li:nth-child(3)'));
    assert.equal(await editor.locator('ul li:first-child').textContent(),'Alpha!');
    assert.deepEqual(await canvas.locator('ul > li').allTextContents(),['Alpha!','BNEWa','GplainNEWma']);

    // Multiple source paragraphs inside one table cell become plain text,
    // preserving table structure and the header + alignment metadata.
    await dispatchPaste('table td',2,'table td',2,
      '<p>One</p><p>Two</p>','One\nTwo');
    assert.equal(await editor.locator('table').count(),1);
    assert.equal(await editor.locator('table td').textContent(),'CeOne\nTwoll');
    assert.equal(await editor.locator('table th').textContent(),'Head');
    assert.equal(await canvas.locator('table td').textContent(),'CeOne\nTwoll');
    assert.equal(await canvas.locator('table td').evaluate(el=>el.style.textAlign),'right');

    // A selection spanning two different cells must be rejected atomically.
    const rejected=await dispatchPaste('table th',1,'table td',1,'<p>Unsafe</p>','Unsafe');
    assert.equal(rejected.before,rejected.after,'cross-cell replacement cannot change the DOM');
    assert.match(await page.locator('.richtext-format-feedback').textContent(),/Több listaelem vagy táblázatcella/);
    assert.equal(await editor.locator('table th').textContent(),'Head');
    assert.equal(await editor.locator('table td').textContent(),'CeOne\nTwoll');
    // A single pasted paragraph is inline at the selection: no unintended
    // sibling paragraphs, while the native caret stays beside the new mark.
    await dispatchPaste('p:last-child',2,'p:last-child',2,
      '<p><strong>INSERT</strong></p>','INSERT');
    assert.deepEqual(await editor.locator('p').allTextContents(),['OuINSERTtro']);
    assert.equal(await editor.locator('p strong').textContent(),'INSERT');
    assert.equal(await editor.locator('p').count(),1,'single-block paste must keep the destination paragraph');
    const caretAfterPaste=await editor.evaluate(el=>{
      const native=window.getSelection();
      const anchor=native?.anchorNode;
      const node=anchor?.nodeType===Node.ELEMENT_NODE?anchor:anchor?.parentElement;
      return {inside:el.contains(anchor),paragraph:node?.closest('p')?.textContent??null,collapsed:native?.isCollapsed};
    });
    assert.deepEqual(caretAfterPaste,{inside:true,paragraph:'OuINSERTtro',collapsed:true},
      'caret remains inside the inserted paragraph, not a detached root marker');
    await editor.evaluate(el=>{el.focus();document.execCommand('insertText',false,'!')});
    assert.deepEqual(await editor.locator('p').allTextContents(),['OuINSERT!tro'],
      'typing continues directly after the pasted Rich Text');
    assert.match(await editor.locator('p strong').textContent(),/INSERT/,'insertion does not remove the pasted bold style');

    // A mobile toolbar may steal selection. Never silently append at page end.
    const outsidePaste=await editor.evaluate(el=>{
      const outside=document.getElementById('save');
      outside.focus();
      const range=document.createRange();range.selectNodeContents(outside);
      const native=window.getSelection();native.removeAllRanges();native.addRange(range);
      const before=el.innerHTML;
      const data=new DataTransfer();data.setData('text/html','<p>LOST</p>');data.setData('text/plain','LOST');
      el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
      return {unchanged:before===el.innerHTML,selectionOutside:!el.contains(native.anchorNode)};
    });
    assert.deepEqual(outsidePaste,{unchanged:true,selectionOutside:true},
      'lost selection cannot change the document');
    assert.match(await page.locator('.richtext-format-feedback').textContent(),/beillesztés helye elveszett/);

    assert.equal(posts.length,0,'pasting locally never invokes Save or Publish');

    if(width===1366){
      await page.locator('#save').click();
      await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
      assert.equal(posts.length,1);assert.equal(posts[0].publish,false);
      assert.equal(published,null,'draft Save must not publish');
      await page.locator('#publish').click();
      await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
      assert.equal(posts.at(-1).publish,true);
      const model=published.pages[pageId].nodes[nodeId].props.richText;
      assert.equal(model.blocks[0].items.length,3);
      assert.equal(model.blocks[0].items[1].map(item=>item.text).join(''),'BNEWa');
      assert.equal(model.blocks[0].items[1].find(item=>item.text==='NEW')?.link?.href,'/p/inserted');
      assert.deepEqual(model.blocks[0].items[2].map(run=>[run.text,run.link?.href??null,run.marks,run.styles?.color??null]),[
        ['G','/p/old',['italic'],'#12345680'],['plain',null,[],null],['NEW','/p/new',['underline'],null],['ma','/p/old',['italic'],'#12345680']
      ]);
      assert.equal(model.blocks[1].rows[0].cells[0].header,true);
      assert.equal(model.blocks[1].rows[0].cells[0].align,'center');
      assert.equal(model.blocks[1].rows[0].cells[1].align,'right');
      assert.equal(model.blocks[1].rows[0].cells[1].children.map(item=>item.text).join(''),'CeOne\nTwoll');
      assert.deepEqual(model.blocks.slice(2).map(block=>block.children.map(run=>run.text).join('')),['OuINSERT!tro']);
      assert.equal(model.blocks[2].children.some(run=>run.text.includes('INSERT')&&run.marks?.includes('bold')),true,
        'formatted runs may merge with the next typed character but retain their bold mark');
      const publicTab=await browser.newPage({viewport:{width:390,height:870}});
      await publicTab.goto(base+'/p/nested-paste');
      const output=publicTab.locator('.visual-richtext');await output.waitFor();
      assert.deepEqual(await output.locator('ul li').allTextContents(),['Alpha!','BNEWa','GplainNEWma']);
      await assertSplicedLi(output.locator('ul li:nth-child(3)'));
      assert.equal(await output.locator('ul li:nth-child(2) a strong').textContent(),'NEW');
      assert.equal(await output.locator('table td').textContent(),'CeOne\nTwoll');
      assert.equal(await output.locator('table th').textContent(),'Head');
      assert.deepEqual(await output.locator('p').allTextContents(),['OuINSERT!tro']);
      assert.match(await output.locator('p strong').textContent(),/INSERT/,'published paste retains its bold text');
      await publicTab.close();
    }
    // Browser-copy fragments are commonly adjacent root inlines, with no
    // surrounding P element. Keep them inside the destination paragraph and
    // retain only the safe link; do not turn spaces into paragraph breaks.
    const priorPublished=JSON.stringify(published),priorPostCount=posts.length;
    await dispatchPaste('p:last-child',0,'p:last-child',2,
      '<strong>Élő</strong> <a href="/p/schedule"><em>menetrend</em></a> <a href="javascript:alert(1)">szöveg</a>',
      'Élő menetrend szöveg');
    const mixedText='Élő menetrend szövegINSERT!tro';
    assert.deepEqual(await editor.locator('p').allTextContents(),[mixedText]);
    assert.equal(await editor.locator('p a').count(),1);
    assert.equal(await editor.locator('p a em').textContent(),'menetrend');
    assert.equal(await editor.locator('p a').getAttribute('href'),'/p/schedule');
    assert.equal(await canvas.locator('p').textContent(),mixedText);
    for(const html of ['<table><tr><td colspan="25">X</td></tr></table>','<div><img src=x onerror=alert(1)></div><p><button>DROP</button></p>']){
      const rejectedInput=await dispatchPaste('p:last-child strong',0,'p:last-child strong',2,html,'');
      assert.equal(rejectedInput.after,rejectedInput.before,'invalid or unsupported merged clipboard cannot erase a noncollapsed selection');
    }
    const mergedHtml='<table><thead><tr><th colspan="2" style="text-align:center">Bevételek</th><th>Év</th></tr></thead><tbody><tr><td rowspan="2">Csoport</td><td><p>Első</p><p><strong>Második</strong></p></td><td>2026</td></tr><tr><td>B</td><td><a href="/p/report">2027</a></td></tr></tbody></table>';
    await editor.evaluate((el,html)=>{
      el.focus();const range=document.createRange();range.setStart(el,el.childNodes.length);range.collapse(true);
      const native=window.getSelection();native.removeAllRanges();native.addRange(range);
      const data=new DataTransfer();data.setData('text/html',html);
      el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
    },mergedHtml);
    const tableRows=async locator=>locator.evaluate(el=>[...el.querySelectorAll('tr')].map(tr=>[...tr.children].map(cell=>cell.textContent)));
    const expectedMerged=[['Bevételek','Év'],['Csoport','Első\nMásodik','2026'],['B','2027']];
    assert.deepEqual(await tableRows(editor.locator('table').last()),expectedMerged);
    assert.equal(await editor.evaluate(el=>{
      const sel=window.getSelection(),anchor=sel.anchorNode,element=anchor?.nodeType===Node.ELEMENT_NODE?anchor:anchor?.parentElement;
      return sel.isCollapsed&&element?.closest('td')===el.querySelector('table:last-child tr:last-child td:last-child');
    }),true,'pasted table caret must be inside the last physical cell, not inside TABLE/TBODY/TR');
    assert.deepEqual(await tableRows(canvas.locator('table').last()),expectedMerged);
    const assertNativeSpans=async table=>{
      assert.equal(await table.locator('tr').nth(0).locator('th').first().getAttribute('colspan'),'2');
      assert.equal(await table.locator('tr').nth(1).locator('td').first().getAttribute('rowspan'),'2');
      assert.equal(await table.locator('td,th').count(),7,'native merged cells do not create placeholder DOM cells');
    };
    await assertNativeSpans(editor.locator('table').last());await assertNativeSpans(canvas.locator('table').last());
    assert.equal(await editor.locator('table').last().locator('th').first().evaluate(el=>el.style.textAlign),'center');
    assert.equal(await editor.locator('table').last().locator('strong').textContent(),'Második');
    // Touch/pointer mode and the native keyboard shortcut must explicitly
    // ignore malicious or formatted clipboard HTML, not silently parse TSV.
    const plainChoice=page.getByRole('checkbox',{name:'Következő beillesztés formázás nélkül'});
    const pasteAtListEnd=async(surface,{html,text='',shortcut=null,selectAll=false})=>surface.evaluate((el,{html,text,shortcut,selectAll})=>{
      const target=el.querySelector('ul li:first-child');el.focus();
      const range=document.createRange();range.selectNodeContents(target);if(!selectAll)range.collapse(false);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      const before=el.innerHTML;
      let keyPrevented=null;
      if(shortcut){
        const key=new KeyboardEvent('keydown',{key:'V',shiftKey:true,ctrlKey:shortcut==='ctrl',metaKey:shortcut==='meta',bubbles:true,cancelable:true});
        el.dispatchEvent(key);keyPrevented=key.defaultPrevented;
      }
      const data=new DataTransfer();data.setData('text/html',html);if(text)data.setData('text/plain',text);
      const paste=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true});
      el.dispatchEvent(paste);
      return {keyPrevented,pastePrevented:paste.defaultPrevented,unchanged:el.innerHTML===before,
        caretInside:selection.isCollapsed&&target.contains(selection.anchorNode)};
    },{html,text,shortcut,selectAll});
    const literal='<b>plain</b>\tTAB\nline';
    const firstItem=surface=>surface.locator('ul li:first-child');
    await plainChoice.check();
    const plainResult=await pasteAtListEnd(editor,{html:'<strong><a href="/p/ignored">UNWANTED</a></strong>',text:literal});
    assert.deepEqual(plainResult,{keyPrevented:null,pastePrevented:true,unchanged:false,caretInside:true});
    assert.equal(await plainChoice.isChecked(),false,'the visible pointer/touch choice is one-shot');
    assert.equal(await firstItem(editor).textContent(),'Alpha!'+literal);
    assert.equal(await firstItem(editor).locator('strong,a,b').count(),0,'formatting and link HTML are ignored; angle brackets are literal');
    assert.equal(await editor.locator('table').count(),2,'tabs in plain mode must not import a TSV table');
    assert.equal(await firstItem(canvas).textContent(),'Alpha!'+literal);
    await page.locator('#undo').evaluate(button=>button.click());await editor.waitFor();
    assert.equal(await firstItem(editor).textContent(),'Alpha!','plain paste is one discrete undo operation');
    await page.locator('#redo').evaluate(button=>button.click());await editor.waitFor();
    assert.equal(await firstItem(editor).textContent(),'Alpha!'+literal);
    // Real OS clipboard access is not needed to exercise the exact native
    // keydown and paste handlers. Keep the key/paste pair in the same task.
    const keyboardResult=await pasteAtListEnd(editor,{html:'<a href="/p/ignored"><em>WRONG</em></a>',text:' KEY',shortcut:width===390?'meta':'ctrl'});
    assert.equal(keyboardResult.keyPrevented,false,'native OS plain-paste shortcut is not swallowed');
    assert.equal(keyboardResult.pastePrevented,true);
    assert.equal(keyboardResult.caretInside,true);
    const plainPrefix='Alpha!'+literal+' KEY';
    assert.equal(await firstItem(editor).textContent(),plainPrefix);
    assert.equal(await firstItem(editor).locator('a,em').count(),0);
    // HTML-only plain mode must reject instead of erasing a live selection.
    await plainChoice.check();
    const htmlOnly=await pasteAtListEnd(editor,{html:'<strong>NO TEXT FALLBACK</strong>',selectAll:true});
    assert.equal(htmlOnly.unchanged,true);
    assert.equal(await plainChoice.isChecked(),false,'a failed paste also consumes one-shot mode');
    assert.match(await page.locator('.richtext-format-feedback').textContent(),/nincs beilleszthető egyszerű szöveg/);
    assert.equal(await firstItem(editor).textContent(),plainPrefix);
    // The following normal formatted paste must remain rich, proving the
    // explicit selection and keyboard latch could not leak into later pastes.
    await pasteAtListEnd(editor,{html:'<strong>NORMAL</strong>',text:'NORMAL'});
    const expectedFirstItem=plainPrefix+'NORMAL';
    const assertPlainItem=async surface=>{
      assert.equal(await firstItem(surface).textContent(),expectedFirstItem);
      assert.deepEqual(await firstItem(surface).locator('strong').allTextContents(),['NORMAL']);
      assert.equal(await firstItem(surface).locator('a,em,b').count(),0);
      assert.equal(await surface.locator('table').count(),2);
    };
    await assertPlainItem(editor);await assertPlainItem(canvas);
    assert.equal(posts.length,priorPostCount,'all clipboard operations remain local until Save');
    await page.locator('#save').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
    assert.equal(posts.length,priorPostCount+1);assert.equal(posts.at(-1).publish,false);
    assert.equal(JSON.stringify(published),priorPublished,'Save must not publish the merged table or inline fragment');
    const saved=draft.pages[pageId].nodes[nodeId].props.richText;
    assert.deepEqual(saved.blocks[0].items[0], [{type:'text',text:plainPrefix,marks:[]},{type:'text',text:'NORMAL',marks:['bold']}]);
    assert.deepEqual(saved.blocks.at(-1).rows.map(row=>row.cells.map(cell=>cell.children.map(run=>run.text).join(''))),expectedMerged);
    assert.equal(saved.blocks.at(-1).rows[0].cells[0].colSpan,2);
    assert.equal(saved.blocks.at(-1).rows[1].cells[0].rowSpan,2);
    const savedParagraph=saved.blocks.find(block=>block.type==='paragraph');
    assert.equal(savedParagraph.children.map(run=>run.text).join(''),mixedText);
    assert.equal(savedParagraph.children.find(run=>run.link)?.link.href,'/p/schedule');
    await page.reload();await page.locator(`.node[data-node-id="${nodeId}"]`).waitFor();
    await page.locator(`.node[data-node-id="${nodeId}"]`).evaluate(node=>node.click());
    await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));
    await page.locator('.inspector-tabs button').nth(1).evaluate(button=>button.click());await editor.waitFor();
    assert.deepEqual(await tableRows(editor.locator('table').last()),expectedMerged);
    await assertNativeSpans(editor.locator('table').last());
    assert.equal(await editor.locator('p').textContent(),mixedText);
    await assertSplicedLi(editor.locator('ul li:nth-child(3)'));
    await assertPlainItem(editor);
    await page.locator('#publish').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
    assert.equal(posts.at(-1).publish,true);
    const latestPublic=await browser.newPage({viewport:{width,height:870}});
    await latestPublic.goto(base+'/p/nested-paste');
    const latestOutput=latestPublic.locator('.visual-richtext');await latestOutput.waitFor();
    assert.equal(await latestOutput.locator('p').textContent(),mixedText);
    await assertSplicedLi(latestOutput.locator('ul li:nth-child(3)'));
    await assertPlainItem(latestOutput);
    assert.equal(await latestOutput.locator('p a').getAttribute('href'),'/p/schedule');
    assert.equal(await latestOutput.locator('p a').count(),1);
    assert.deepEqual(await tableRows(latestOutput.locator('table').last()),expectedMerged);
    await assertNativeSpans(latestOutput.locator('table').last());
    assert.equal(await latestOutput.locator('table').last().locator('strong').textContent(),'Második');
    assert.equal(await latestOutput.locator('table').last().locator('a').getAttribute('href'),'/p/report');
    await latestPublic.close();

    // Inserting at the editor root boundary must not replace the first UL.
    const rootInsert=await editor.evaluate(async el=>{
      const {pasteRichTextDocument}=await import('/editor-v2/core/richtext-paste.js?v=20261203-editor-pro-authoring-v1');
      const native=window.getSelection(),range=document.createRange();
      range.setStart(el,0);range.collapse(true);
      native.removeAllRanges();native.addRange(range);
      const ok=pasteRichTextDocument(el,{
        schemaVersion:1,type:'richtext-document',
        blocks:[{type:'paragraph',children:[{type:'text',text:'PREFIX',marks:[]}]}]
      });
      const anchor=native.anchorNode;
      const element=anchor?.nodeType===Node.ELEMENT_NODE?anchor:anchor?.parentElement;
      return {ok,first:el.firstElementChild?.textContent,
        listCount:el.querySelectorAll('ul').length,
        caretParagraph:element?.closest('p')?.textContent};
    });
    assert.deepEqual(rootInsert,{ok:true,first:'PREFIX',listCount:1,caretParagraph:'PREFIX'},
      'root-level insertion is zero-width and does not delete the first list');

    // Two imported blocks intentionally remain separate, unlike one inline
    // fragment. Check the pure shared paste engine without touching the draft.
    const multi=await page.evaluate(async()=>{
      const {renderRichTextEditor}=await import('/editor-v2/core/richtext-engine.js?v=20261203-editor-pro-authoring-v1');
      const {pasteRichTextDocument}=await import('/editor-v2/core/richtext-paste.js?v=20261203-editor-pro-authoring-v1');
      const host=document.createElement('div');host.contentEditable='true';
      document.body.append(host);
      renderRichTextEditor(host,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'paragraph',children:[{type:'text',text:'BeforeAfter',marks:[]}]}
      ]});
      const text=document.createTreeWalker(host.firstElementChild,NodeFilter.SHOW_TEXT).nextNode();
      const range=document.createRange();range.setStart(text,6);range.collapse(true);
      const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
      const ok=pasteRichTextDocument(host,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'paragraph',children:[{type:'text',text:'First',marks:['bold']}]},
        {type:'paragraph',children:[{type:'text',text:'Second',marks:['italic']}]}
      ]});
      const result={ok,paragraphs:[...host.children].map(el=>el.textContent),
        strong:host.querySelector('strong')?.textContent,
        italic:host.querySelector('em')?.textContent};
      host.remove();return result;
    });
    assert.deepEqual(multi,{ok:true,paragraphs:['Before','First','Second','After'],strong:'First',italic:'Second'});

    // Paste within a linked paragraph and table cell uses the same canonical
    // splice as LI. A subsequent structured list paste leaves a valid LI caret.
    const inlineTargets=await page.evaluate(async()=>{
      const {renderRichTextEditor,richTextEditorToDocument}=await import('/editor-v2/core/richtext-engine.js?v=20261203-editor-pro-authoring-v1');
      const {pasteRichTextDocument}=await import('/editor-v2/core/richtext-paste.js?v=20261203-editor-pro-authoring-v1');
      const {importRichTextClipboard}=await import('/editor-v2/core/richtext-import.js?v=20261202-editor-advanced-v1');
      const host=document.createElement('div');host.contentEditable='true';document.body.append(host);
      const old=()=>[{type:'text',text:'LINK',marks:['bold'],link:{href:'/p/old'}}];
      renderRichTextEditor(host,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'heading',level:2,align:'right',children:old()},
        {type:'table',rows:[{cells:[{header:true,align:'center',children:old()}]}]}
      ]});
      const selections=[];
      const payload=importRichTextClipboard({html:'<p><span style="background-color:rgba(255,0,0,.5)">PLAIN</span><a href="/p/new"><em>NEW</em></a></p>'});
      for(const target of [host.querySelector('h2'),host.querySelector('th')]){
        const text=document.createTreeWalker(target,NodeFilter.SHOW_TEXT).nextNode(), native=window.getSelection();
        host.focus(); const range=document.createRange();range.setStart(text,1);range.setEnd(text,3);
        native.removeAllRanges();native.addRange(range);
        const ok=pasteRichTextDocument(host,payload);
        selections.push({ok,tag:target.tagName,text:target.textContent,align:target.style.textAlign,
          nestedLinks:target.querySelectorAll('a a').length,
          links:[...target.querySelectorAll('a')].map(a=>[a.getAttribute('href'),a.textContent]),
          bold:[...target.querySelectorAll('strong')].map(node=>node.textContent),
          caretOnTarget:native.isCollapsed&&target.contains(native.anchorNode)&&
            !(native.anchorNode.nodeType===Node.ELEMENT_NODE?native.anchorNode:native.anchorNode.parentElement).closest('a')});
      }
      const imported=richTextEditorToDocument(host);
      const native=window.getSelection(), range=document.createRange();
      range.setStart(host,host.childNodes.length);range.collapse(true);
      native.removeAllRanges();native.addRange(range);
      pasteRichTextDocument(host,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'numbered-list',items:[[{type:'text',text:'One',marks:[]}],[{type:'text',text:'Two',marks:[]}]]}
      ]});
      const listCaret=native.isCollapsed&&host.querySelector('ol li:last-child').contains(native.anchorNode);
      const result={selections,listCaret,highlight:imported.blocks[0].children.find(run=>run.text==='PLAIN')?.styles?.backgroundColor,
        tableHighlight:imported.blocks[1].rows[0].cells[0].children.find(run=>run.text==='PLAIN')?.styles?.backgroundColor};
      host.remove();return result;
    });
    const splicedExpected={ok:true,text:'LPLAINNEWK',nestedLinks:0,
      links:[['/p/old','L'],['/p/new','NEW'],['/p/old','K']],bold:['L','K'],caretOnTarget:true};
    assert.deepEqual(inlineTargets.selections,[
      {...splicedExpected,tag:'H2',align:'right'},{...splicedExpected,tag:'TH',align:'center'}
    ]);
    assert.equal(inlineTargets.listCaret,true,'pasted list caret is in the last item instead of the list wrapper');
    assert.equal(inlineTargets.highlight,'#ff000080');
    assert.equal(inlineTargets.tableHighlight,'#ff000080');


    // Mixed paragraph selections must not silently remove a complete table
    // or list in the middle. Both Inspector mobile/desktop browser paths share
    // this production paste engine; use isolated DOM to avoid modifying draft.
    const crossStructure=await page.evaluate(async()=>{
      const {renderRichTextEditor}=await import('/editor-v2/core/richtext-engine.js?v=20261203-editor-pro-authoring-v1');
      const {pasteRichTextDocument}=await import('/editor-v2/core/richtext-paste.js?v=20261203-editor-pro-authoring-v1');
      const text=value=>[{type:'text',text:value,marks:[]}];
      const host=document.createElement('div');host.contentEditable='true';
      document.body.append(host);
      renderRichTextEditor(host,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'paragraph',children:text('LeadAlpha')},
        {type:'table',rows:[{cells:[
          {header:true,children:text('Header')},
          {header:false,children:text('Cell')}
        ]}]},
        {type:'paragraph',children:text('MiddleText')},
        {type:'bulleted-list',items:[text('One'),text('Two')]},
        {type:'paragraph',children:text('TailOmega')}
      ]});
      const replacement={schemaVersion:1,type:'richtext-document',blocks:[
        {type:'paragraph',children:text('REPLACED')}
      ]};
      const native=window.getSelection();
      const choose=(startNode,startOffset,endNode,endOffset)=>{
        const range=document.createRange();
        range.setStart(startNode,startOffset);range.setEnd(endNode,endOffset);
        native.removeAllRanges();native.addRange(range);
      };
      const firstText=element=>document.createTreeWalker(element,NodeFilter.SHOW_TEXT).nextNode();
      const check=(label,startNode,startOffset,endNode,endOffset)=>{
        choose(startNode,startOffset,endNode,endOffset);
        const before=host.innerHTML;
        let rejected=false,message='';
        try{pasteRichTextDocument(host,replacement)}
        catch(error){rejected=true;message=String(error.message)}
        return {label,rejected,unchanged:before===host.innerHTML,
          structurePreserved:host.querySelector('table th')?.textContent==='Header'&&
            host.querySelectorAll('ul > li').length===2,
          message};
      };
      const cases=[
        check('paragraph-to-paragraph across table',
          firstText(host.children[0]),4,firstText(host.children[2]),6),
        check('paragraph-to-paragraph across list',
          firstText(host.children[2]),3,firstText(host.children[4]),4),
        check('collapsed inside table wrapper',
          host.querySelector('tbody'),0,host.querySelector('tbody'),0),
        check('collapsed inside list wrapper',
          host.querySelector('ul'),1,host.querySelector('ul'),1),
        check('root selection including table',host,0,host,2)
      ];
      // Adjacent ordinary paragraphs still support replacing a cross-block
      // selection with formatted text; the protection is intentionally narrow.
      const safe=document.createElement('div');safe.contentEditable='true';
      document.body.append(safe);
      renderRichTextEditor(safe,{schemaVersion:1,type:'richtext-document',blocks:[
        {type:'paragraph',children:text('LeftPart')},
        {type:'paragraph',children:text('RightPart')}
      ]});
      choose(firstText(safe.children[0]),4,firstText(safe.children[1]),5);
      const ok=pasteRichTextDocument(safe,{
        schemaVersion:1,type:'richtext-document',blocks:[
          {type:'paragraph',children:[{type:'text',text:'NEW',marks:['bold']}]}
        ]
      });
      const allowed={ok,paragraphs:[...safe.children].map(el=>el.textContent),
        bold:safe.querySelector('strong')?.textContent,
        caretInside:safe.contains(native.anchorNode)};
      host.remove();safe.remove();
      return {cases,allowed};
    });
    assert.equal(crossStructure.cases.length,5);
    for(const result of crossStructure.cases){
      assert.equal(result.rejected,true,result.label+' must refuse unsafe paste');
      assert.equal(result.unchanged,true,result.label+' must preserve the complete original DOM');
      assert.equal(result.structurePreserved,true,result.label+' must keep lists and tables intact');
      assert.match(result.message,/kijelölés|kurzorhely/,result.label+' needs useful feedback');
    }
    assert.deepEqual(crossStructure.allowed,
      {ok:true,paragraphs:['Left','NEW','Part'],bold:'NEW',caretInside:true},
      'ordinary adjacent paragraph replacement still works and keeps its marks');

    if(width===1366){
      const writes=posts.length,liveBefore=JSON.stringify(published);
      await page.locator(`.node[data-node-id="${nodeId}"] .canvas-edit-richtext:not(.canvas-format-richtext)`).evaluate(button=>button.click());
      const direct=page.locator(`.node[data-node-id="${nodeId}"] .richtext-inline-surface`);await direct.waitFor();
      const previousText=await firstItem(direct).textContent();
      const result=await pasteAtListEnd(direct,{html:'<a href="/p/not-canvas"><em>FORMATTED</em></a>',text:' CANVAS',shortcut:'ctrl'});
      assert.equal(result.keyPrevented,false);assert.equal(result.pastePrevented,true);assert.equal(result.caretInside,true);
      assert.equal(await firstItem(direct).textContent(),previousText+' CANVAS');
      assert.equal(await firstItem(direct).locator('a,em').count(),0);
      assert.equal(posts.length,writes,'canvas plain paste is also local');
      assert.equal(JSON.stringify(published),liveBefore,'canvas paste cannot update the published revision');
    }
    assert.deepEqual(errors,[],`no page errors at ${width}px`);
    await page.close();
  }
});
