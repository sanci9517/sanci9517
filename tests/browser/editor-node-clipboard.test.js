import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const root=resolve(import.meta.dirname,'../../public');

test('node clipboard keyboard flow duplicates nested nodes into the draft; Save stays separate from Publish',async t=>{
  const initial=createDocument(),pageId=initial.activePageId,page=initial.pages[pageId];
  const destinationId='destination-page',destinationDocument=createDocument(createPage({id:destinationId,name:'Másik oldal',slug:'masik-oldal'}));
  const siteId='site-clipboard-test';initial.siteId=siteId;destinationDocument.siteId=siteId;
  const section=createNode(NODE_TYPES.SECTION,{name:'Másolási próba',parentId:page.rootId});
  const copyText=createNode(NODE_TYPES.TEXT,{name:'Beágyazott szöveg',parentId:section.id,props:{text:'Másolatba kerül'}});
  const tabs=createNode(NODE_TYPES.TABS,{name:'Célfülek',parentId:section.id,props:{items:[{title:'Első fül'}]}});
  const actionButton=createNode(NODE_TYPES.BUTTON,{name:'Belső oldalinterakció',parentId:section.id,props:{text:'Fülre ugrás',href:''},metadata:{contentVersion:1}});
  actionButton.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:tabs.id,itemIndex:0}];
  const assetImage=createNode(NODE_TYPES.IMAGE,{name:'Webhely média',parentId:section.id,props:{src:'/media/asset-123',mediaAssetId:'asset-123'}});
  section.children.push(copyText.id,tabs.id,actionButton.id,assetImage.id);
  const first=createNode(NODE_TYPES.TEXT,{name:'Első kijelölhető',parentId:page.rootId,props:{text:'Első kijelölhető'}});
  const last=createNode(NODE_TYPES.TEXT,{name:'Utolsó kijelölhető',parentId:page.rootId,props:{text:'Utolsó kijelölhető'}});
  page.nodes[section.id]=section;page.nodes[copyText.id]=copyText;page.nodes[tabs.id]=tabs;page.nodes[actionButton.id]=actionButton;page.nodes[assetImage.id]=assetImage;
  page.nodes[first.id]=first;page.nodes[last.id]=last;page.nodes[page.rootId].children.push(first.id,section.id,last.id);
  let draft=structuredClone(initial),destinationDraft=structuredClone(destinationDocument),published=null,revision=1,destinationRevision=1;const posts=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[
      {id:pageId,slug:'clipboard',title:'Clipboard',content:draft,revision,isPublished:Boolean(published)},
      {id:destinationId,slug:'masik-oldal',title:'Másik oldal',content:destinationDraft,revision:destinationRevision,isPublished:false}
    ]});
    if(url.pathname==='/api/admin/editor'){
      const requestedPageId=url.searchParams.get('pageId');
      if(req.method==='GET'){const selected=requestedPageId===destinationId?destinationDraft:draft;const selectedRevision=requestedPageId===destinationId?destinationRevision:revision;return json({ok:true,data:{page:{id:requestedPageId,document:selected,publishedRevisionId:requestedPageId===pageId&&published?'published':null},revisions:[{id:'revision-'+selectedRevision,version:selectedRevision}]}})}
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);
      if(request.pageId===destinationId){destinationDraft=structuredClone(request.document);destinationRevision++}
      else {draft=structuredClone(request.document);revision++;if(request.publish)published=structuredClone(draft)}
      const nextRevision=request.pageId===destinationId?destinationRevision:revision;
      return json({ok:true,data:{pageId:request.pageId,version:nextRevision,revisionId:'revision-'+nextRevision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'clipboard',title:'Clipboard',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Clipboard test'}});
    const asset=url.pathname==='/p/clipboard'?'/visual-page.html':url.pathname;
    const file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});

  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(10000);
  const errors=[],dialogs=[];tab.on('pageerror',error=>errors.push(error.message));tab.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss()});
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await tab.locator('.rail-btn[data-tab="layers"]').click();

  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  assert.equal(await tab.locator('#selection').textContent(),`Kijelölés: ${section.id}`,'layer selection focuses the source before keyboard copy');
  await tab.locator('.more-actions > summary').click();
  await tab.locator('#nodeClipboardMenu > summary').click();
  assert.equal(await tab.locator('#copyNodes').isEnabled(),true,'the pointer copy action is available for a valid selection');
  assert.equal(await tab.locator('#pasteNodes').isEnabled(),false,'paste remains disabled until a same-page clipboard snapshot exists');
  await tab.locator('.more-actions > summary').click();

  // Explicit duplicate preserves the original parent and works independently
  // from the clipboard. It must not issue Save or Publish requests.
  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  await tab.keyboard.press('Control+d');
  const duplicateFeedback=await tab.evaluate(()=>({status:document.querySelector('#saveStatus')?.textContent,selection:document.querySelector('#selection')?.textContent,disabled:document.querySelector('#duplicateSelection')?.disabled,focus:document.activeElement?.outerHTML.slice(0,200)}));
  assert.match(duplicateFeedback.status,/duplikálva/,JSON.stringify({...duplicateFeedback,dialogs}));
  const duplicatedSection=tab.locator('#layersTree .layer-row strong').filter({hasText:'Másolási próba másolat'});
  assert.equal(await duplicatedSection.count(),1);
  assert.equal(await tab.locator('#canvas .page-canvas > .node > .node').count(),4,'duplicate remains beside its source');
  await tab.keyboard.press('Control+z');
  await duplicatedSection.waitFor({state:'detached'});
  assert.equal(posts.length,0);

  // The selected container, not its parent, is the explicit paste destination.
  await tab.locator(`#layersTree .layer-row[data-node-id="${first.id}"]`).click();
  await tab.keyboard.press('Control+c');
  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  await tab.locator('.more-actions > summary').click();
  if(!await tab.locator('#nodeClipboardMenu').evaluate(el=>el.open))await tab.locator('#nodeClipboardMenu > summary').click();
  await tab.locator('#pasteInsideNodes').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('beillesztve'));
  const insideClone=tab.locator(`#canvas .node[data-node-id="${section.id}"] .node`).filter({hasText:'Első kijelölhető'});
  assert.equal(await insideClone.count(),1);
  const targetAfterPaste=await insideClone.getAttribute('data-node-id');
  assert.notEqual(targetAfterPaste,first.id);
  await tab.locator('#undo').click();
  await insideClone.waitFor({state:'detached'});
  if(await tab.locator('.more-actions').evaluate(el=>el.open))await tab.locator('.more-actions > summary').click();
  assert.equal(posts.length,0);

  // The new keyboard range selection must feed the exact same clipboard path
  // as pointer/modifier selection, including a nested subtree and one undoable
  // draft paste. This catches regressions at the EDT-037/EDT-038 boundary.
  const firstRow=tab.locator(`#layersTree .layer-row[data-node-id="${first.id}"]`);
  const sectionRow=tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`);
  await firstRow.click();
  assert.equal(await firstRow.evaluate(row=>document.activeElement===row),true,'clicking a layer keeps keyboard focus on the rerendered row');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.waitForFunction(({firstId,sectionId})=>{
    const firstRow=document.querySelector(`.layer-row[data-node-id="${CSS.escape(firstId)}"]`);
    const sectionRow=document.querySelector(`.layer-row[data-node-id="${CSS.escape(sectionId)}"]`);
    return firstRow?.getAttribute('aria-selected')==='true'&&sectionRow?.getAttribute('aria-selected')==='true'&&document.activeElement===sectionRow;
  },{firstId:first.id,sectionId:section.id});
  await tab.keyboard.press('Control+c');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem másolva'));
  await tab.keyboard.press('Control+v');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem beillesztve'));
  const copiedFirstRows=tab.locator(`#layersTree .layer-row strong`);
  assert.equal(await copiedFirstRows.filter({hasText:'Első kijelölhető'}).count(),2,'Shift-selected root siblings are both copied');
  assert.equal(await copiedFirstRows.filter({hasText:'Másolási próba'}).count(),2,'the copied sibling retains its nested subtree root');
  const rangeCopyRows=await tab.locator('#layersTree .layer-row').evaluateAll(rows=>rows.map(row=>({id:row.dataset.nodeId,label:row.querySelector('strong')?.textContent})));
  const clonedSectionId=rangeCopyRows.find(row=>row.id!==first.id&&row.id!==section.id&&row.label==='Másolási próba másolat')?.id;
  assert.ok(clonedSectionId,'the keyboard range clipboard contains the cloned section');
  assert.ok(await tab.locator(`#canvas .node[data-node-id="${clonedSectionId}"]`).getByText('Másolatba kerül',{exact:true}).count(),'the copied section includes its child content');
  assert.equal(posts.length,0,'keyboard range paste stays local until the separate Save action');
  await tab.keyboard.press('Control+z');
  await tab.locator(`#layersTree .layer-row[data-node-id="${clonedSectionId}"]`).waitFor({state:'detached'});
  assert.equal(await copiedFirstRows.filter({hasText:'Első kijelölhető'}).count(),1,'one Undo removes the entire keyboard range paste');
  await tab.keyboard.press('Control+Shift+z');
  await tab.locator(`#layersTree .layer-row[data-node-id="${clonedSectionId}"]`).waitFor({state:'visible'});

  // The multi-selection contract is driven through the actual Layers UI. Select
  // in reverse canvas order to prove clipboard order is deterministic, and
  // ensure one Undo/Redo treats both pasted roots as a single operation.
  await tab.locator(`#layersTree .layer-row[data-node-id="${last.id}"]`).click();
  await tab.locator(`#layersTree .layer-row[data-node-id="${first.id}"]`).click({modifiers:['Control']});
  await tab.keyboard.press('Control+c');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem másolva'));
  await tab.keyboard.press('Control+v');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem beillesztve'));
  const copiedFirst=tab.locator('#canvas .page-canvas > .node > .node').filter({hasText:'Első kijelölhető'}).last();
  const copiedLast=tab.locator('#canvas .page-canvas > .node > .node').filter({hasText:'Utolsó kijelölhető'}).last();
  const copiedFirstId=await copiedFirst.getAttribute('data-node-id');
  const copiedLastId=await copiedLast.getAttribute('data-node-id');
  assert.notEqual(copiedFirstId,first.id);
  assert.notEqual(copiedLastId,last.id);
  const directChildIds=await tab.locator('#canvas .page-canvas > .node > .node').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId));
  assert.ok(directChildIds.indexOf(copiedFirstId)<directChildIds.indexOf(copiedLastId),'multi-paste follows canvas order, not modifier-click order');
  assert.equal(posts.length,0,'multi-copy/paste remains a local draft change before Save');
  await tab.keyboard.press('Control+z');
  assert.equal(await tab.locator(`#canvas .node[data-node-id="${copiedFirstId}"],#canvas .node[data-node-id="${copiedLastId}"]`).count(),0,
    'one Undo removes every root from the multi-paste batch');
  await tab.keyboard.press('Control+Shift+z');
  await tab.locator(`#canvas .node[data-node-id="${copiedFirstId}"]`).waitFor();
  await tab.locator(`#canvas .node[data-node-id="${copiedLastId}"]`).waitFor();

  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  await tab.keyboard.press('Control+c');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('másolva'));
  await tab.locator('.more-actions > summary').click();
  await tab.locator('#nodeClipboardMenu > summary').click();
  assert.equal(await tab.locator('#pasteNodes').isEnabled(),true,'copy enables the explicit pointer paste action');
  await tab.locator('.more-actions > summary').click();
  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  const copiedRootIdsBeforePaste=await tab.locator('#layersTree .layer-row').evaluateAll(rows=>rows.filter(row=>row.querySelector('strong')?.textContent==='Másolási próba másolat').map(row=>row.dataset.nodeId));
  await tab.keyboard.press('Control+v');
  await tab.waitForFunction(previousIds=>[...document.querySelectorAll('#layersTree .layer-row')]
    .some(row=>row.querySelector('strong')?.textContent==='Másolási próba másolat'&&!previousIds.includes(row.dataset.nodeId)),copiedRootIdsBeforePaste);
  const copiedRootRows=await tab.locator('#layersTree .layer-row').evaluateAll(rows=>rows
    .filter(row=>row.querySelector('strong')?.textContent==='Másolási próba másolat')
    .map(row=>({id:row.dataset.nodeId,label:row.querySelector('strong')?.textContent})));
  const copiedId=copiedRootRows.find(row=>!copiedRootIdsBeforePaste.includes(row.id))?.id;
  assert.ok(copiedId,'the latest paste has a new section root');
  const copiedRoot=tab.locator(`#canvas .node[data-node-id="${copiedId}"]`);
  assert.notEqual(copiedId,section.id);
  assert.match(await copiedRoot.textContent(),/Másolatba kerül/,'paste includes the nested subtree');
  assert.equal(posts.length,0,'copy and paste only change the local editor draft before Save');

  await tab.keyboard.press('Control+z');
  assert.equal(await tab.locator(`#canvas .node[data-node-id="${copiedId}"]`).count(),0,'one Undo removes the complete paste operation');
  await tab.keyboard.press('Control+Shift+z');
  await tab.locator(`#canvas .node[data-node-id="${copiedId}"]`).waitFor();
  await tab.locator('#save').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(published,null,'Save does not publish pasted content');
  assert.ok(draft.pages[pageId].nodes[copiedId]);
  const pastedChildren=draft.pages[pageId].nodes[copiedId].children;
  const pastedTabs=draft.pages[pageId].nodes[pastedChildren[1]];
  const pastedActionButton=draft.pages[pageId].nodes[pastedChildren[2]];
  assert.equal(pastedActionButton.interactions[0].targetId,pastedTabs.id,'copied internal page actions target their copied component');

  await tab.reload();
  await tab.locator(`#canvas .node[data-node-id="${copiedId}"]`).waitFor();
  assert.equal(published,null,'the copied subtree is present in the saved draft only');
  await tab.locator('#publish').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1).publish,true);
  const publicTab=await browser.newPage({viewport:{width:390,height:844}});
  await publicTab.goto(`http://127.0.0.1:${server.address().port}/p/clipboard`);
  await publicTab.getByText('Másolatba kerül',{exact:true}).last().waitFor();

  // The tenant context is server supplied and intentionally survives a page
  // switch. A copied subtree can move between drafts on this site, while the
  // Page Model mutation remains undoable and Save still cannot Publish it.
  await tab.locator('#pageSelect').selectOption(pageId);
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  await tab.keyboard.press('Control+c');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem másolva ezen a webhelyen'));
  await tab.locator('#pageSelect').selectOption(destinationId);
  await tab.locator('#canvas .page-canvas').waitFor();
  await tab.locator('.more-actions > summary').click();
  await tab.locator('#nodeClipboardMenu > summary').click();
  assert.equal(await tab.locator('#pasteNodes').isEnabled(),true,'the site-scoped clipboard remains available on another page in the same site');
  await tab.locator('#pasteNodes').click();
  await tab.locator('.more-actions > summary').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem beillesztve a piszkozatba'));
  const crossPageCopy=tab.locator('#layersTree .layer-row').filter({has:tab.locator('strong', {hasText:'Másolási próba másolat'})});
  assert.equal(await crossPageCopy.count(),1,'cross-page paste creates the expected subtree on the destination page');
  const crossPageRootId=await crossPageCopy.getAttribute('data-node-id');
  assert.notEqual(crossPageRootId,section.id,'cross-page paste remaps the root ID');
  assert.ok(await tab.locator(`#canvas .node[data-node-id="${crossPageRootId}"]`).getByText('Másolatba kerül',{exact:true}).count(),'cross-page paste retains the nested subtree');
  await tab.keyboard.press('Control+z');
  await tab.locator(`#layersTree .layer-row[data-node-id="${crossPageRootId}"]`).waitFor({state:'detached'});
  await tab.keyboard.press('Control+Shift+z');
  await tab.locator(`#layersTree .layer-row[data-node-id="${crossPageRootId}"]`).waitFor({state:'visible'});
  const crossPageSave=posts.length;
  await tab.locator('#save').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,crossPageSave+1);
  assert.equal(posts.at(-1).pageId,destinationId);
  assert.equal(posts.at(-1).publish,false,'cross-page Save remains separate from Publish');
  const destinationPasted=destinationDraft.pages[destinationId].nodes[crossPageRootId];
  assert.ok(destinationPasted,'the paste is persisted in the destination draft');
  const pastedImage=destinationDraft.pages[destinationId].nodes[destinationPasted.children[3]];
  assert.notEqual(pastedImage.id,assetImage.id);
  assert.equal(pastedImage.props.mediaAssetId,'asset-123','same-site media references survive cross-page copy');
  assert.equal(published.pages[pageId].nodes[published.pages[pageId].nodes[clonedSectionId].children[0]].props.text,'Másolatba kerül');
  await tab.reload();
  await tab.locator(`#canvas .node[data-node-id="${crossPageRootId}"]`).waitFor();
  assert.equal(published.pages[pageId].nodes[published.pages[pageId].nodes[clonedSectionId].children[0]].props.text,'Másolatba kerül','destination draft save leaves the source live snapshot intact');

  // Exercise the mobile long-press selection path and mobile action bar with
  // touch PointerEvents in Chromium. This is automated browser coverage, not
  // the full Editor's deferred physical-device acceptance.
  const postsBeforeMobile=posts.length;
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const touch={pointerId:7,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:20,clientY:20};
  await mobile.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  const firstTouch=mobile.locator(`#canvas .node[data-node-id="${first.id}"]`);
  await firstTouch.dispatchEvent('pointerdown',touch);
  await mobile.waitForTimeout(500);
  await mobile.locator('#mobileMultiSelectBar:not([hidden])').waitFor();
  await firstTouch.dispatchEvent('pointerup',{...touch,buttons:0});
  const lastTouch=mobile.locator(`#canvas .node[data-node-id="${last.id}"]`);
  await lastTouch.dispatchEvent('pointerdown',touch);
  await lastTouch.dispatchEvent('pointerup',{...touch,buttons:0});
  await mobile.waitForFunction(()=>document.querySelector('#mobileSelectionCount')?.textContent==='2 elem kijelölve');
  assert.equal(await mobile.locator('#mobileCopyNodes').isEnabled(),true,'mobile multi-select exposes its copy action');
  await mobile.locator('#mobileCopyNodes').click();
  await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem másolva'));
  assert.equal(await mobile.locator('#mobilePasteNodes').isEnabled(),true,'copy enables the mobile paste action');
  await mobile.locator('#mobilePasteNodes').click();
  await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem beillesztve'));
  const mobileClones=mobile.locator('#canvas .page-canvas > .node > .node').filter({hasText:/Első kijelölhető|Utolsó kijelölhető/});
  assert.equal(await mobileClones.count(),7,'mobile paste appends two roots alongside the original, keyboard-range clone and saved desktop copies');
  assert.equal(posts.length,postsBeforeMobile,'mobile copy/paste adds no server write before an explicit Save');
  await mobile.locator('#mobileUndo').click();
  assert.equal(await mobileClones.count(),5,'one mobile Undo removes both pasted roots and keeps the original and desktop copies');

  // The touch multi-select path above does not exercise keyboard clipboard
  // shortcuts inside the 320px mobile shell. Open the real Layers drawer and
  // run copy/paste from a keyboard-focused row at the narrowest supported
  // viewport; this must stay an undoable local draft operation.
  const narrowMobile=await browser.newPage({viewport:{width:320,height:850},isMobile:true,hasTouch:true});
  narrowMobile.setDefaultTimeout(10000);
  await narrowMobile.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await narrowMobile.locator('#editorMenu').tap();
  await narrowMobile.waitForFunction(()=>!document.querySelector('#leftDock')?.classList.contains('closed'));
  await narrowMobile.locator('#leftTabLayers').tap();
  const narrowRow=narrowMobile.locator(`#layersTree .layer-row[data-node-id="${first.id}"]`);
  await narrowRow.waitFor({state:'visible'});
  await narrowRow.click();
  await narrowRow.focus();
  assert.equal(await narrowRow.evaluate(row=>document.activeElement===row),true,'the mobile Layers row is the keyboard focus target before copy');
  const beforeNarrowPaste=posts.length;
  await narrowMobile.keyboard.press('Control+c');
  await narrowMobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem másolva ezen a webhelyen'));
  const firstRowIdsBeforePaste=await narrowMobile.locator('#layersTree .layer-row strong').filter({hasText:'Első kijelölhető'}).evaluateAll(rows=>rows.map(row=>row.closest('.layer-row').dataset.nodeId));
  await narrowMobile.keyboard.press('Control+v');
  await narrowMobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem beillesztve'));
  const narrowCopy=narrowMobile.locator('#layersTree .layer-row strong').filter({hasText:'Első kijelölhető'});
  const firstRowIdsAfterPaste=await narrowCopy.evaluateAll(rows=>rows.map(row=>row.closest('.layer-row').dataset.nodeId));
  assert.equal(firstRowIdsAfterPaste.length,firstRowIdsBeforePaste.length+1,'mobile keyboard paste adds one layer to the real Layers tree');
  const narrowCloneId=firstRowIdsAfterPaste.find(id=>!firstRowIdsBeforePaste.includes(id));
  assert.ok(narrowCloneId,'mobile keyboard paste assigns the new layer a distinct node ID');
  assert.equal(posts.length,beforeNarrowPaste,'mobile keyboard copy/paste sends no Save or Publish request');
  await narrowMobile.keyboard.press('Control+z');
  await narrowMobile.locator(`#layersTree .layer-row[data-node-id="${narrowCloneId}"]`).waitFor({state:'detached'});
  assert.equal(await narrowCopy.count(),firstRowIdsBeforePaste.length,'one mobile keyboard Undo removes the copied layer');
  assert.equal(posts.length,beforeNarrowPaste,'mobile keyboard Undo remains local');
  assert.deepEqual(errors,[]);
});

test('Editor copy and paste stay disabled when the loaded document has no tenant scope',async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId];
  const section=createNode(NODE_TYPES.SECTION,{name:'Scope nélküli elem',parentId:page.rootId});
  page.nodes[section.id]=section;page.nodes[page.rootId].children.push(section.id);
  let writes=0;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'scope-nelkul',title:'Scope nélkül',content:document,revision:1,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document,publishedRevisionId:null},revisions:[]}});
      writes++;return json({ok:true,data:{pageId,version:2,revisionId:'unexpected',published:false}});
    }
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream'));res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(8000);
  const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);
  await tab.locator(`.page-canvas .node[data-node-id="${section.id}"]`).waitFor({state:'attached'});
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const row=tab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`);await row.click();
  assert.equal(await tab.locator('#copyNodes').isDisabled(),true,'copy requires an authenticated site scope even for a visible, unlocked node');
  assert.equal(await tab.locator('#pasteNodes').isDisabled(),true,'paste never trusts the page ID when the tenant scope is absent');
  assert.equal(await tab.locator('#duplicateSelection').isDisabled(),false,'same-page duplication remains available because it does not cross the tenant clipboard boundary');
  await tab.keyboard.press('Control+c');await tab.keyboard.press('Control+v');
  assert.equal(await tab.locator('#copyNodes').isDisabled(),true);
  assert.equal(await tab.locator('#pasteNodes').isDisabled(),true);
  assert.equal(writes,0,'scope-free keyboard attempts make no draft or publish request');
  assert.deepEqual(errors,[]);
});

test('node keyboard clipboard stays tenant-local across tabs and account reloads without browser clipboard access',async t=>{
  const alpha=createDocument(),pageId=alpha.activePageId,alphaPage=alpha.pages[pageId];
  alpha.siteId='site-alpha';
  const section=createNode(NODE_TYPES.SECTION,{name:'Saját réteg',parentId:alphaPage.rootId});
  const child=createNode(NODE_TYPES.TEXT,{name:'Saját szöveg',parentId:section.id,props:{text:'Privát másolási tartalom'}});
  section.children.push(child.id);alphaPage.nodes[section.id]=section;alphaPage.nodes[child.id]=child;alphaPage.nodes[alphaPage.rootId].children.push(section.id);
  const bravo=structuredClone(alpha);bravo.siteId='site-bravo';
  // Deliberately retain colliding page, root and node IDs across sites.
  const docs={alpha,bravo};let writes=0;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),actor=/\bcreator=(alpha|bravo)\b/.exec(req.headers.cookie||'')?.[1]||'alpha',document=docs[actor];
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:actor==='alpha'?'user-alpha':'user-bravo'}}});
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'start',title:'Kezdőlap',content:document,revision:1,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:actor==='alpha'?'user-alpha':'user-bravo',page:{id:pageId,document,publishedRevisionId:null},revisions:[]}});
      writes++;return json({ok:true,data:{pageId,version:2,revisionId:'unexpected',published:false}});
    }
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:actor==='alpha'?'Alpha':'Bravo'}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
  t.after(async()=>{await context.close();await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const alphaTab=await context.newPage();alphaTab.setDefaultTimeout(8000);
  await context.addCookies([{name:'creator',value:'alpha',url:base}]);
  await alphaTab.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);
  await alphaTab.locator('.rail-btn[data-tab="layers"]').click();
  const alphaRow=alphaTab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`);
  await alphaRow.click();
  assert.equal(await alphaTab.evaluate(()=>navigator.clipboard),undefined,'this browser session has no Clipboard API permission or object');
  await alphaTab.keyboard.press('Control+c');
  await alphaTab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem másolva ezen a webhelyen'));
  assert.equal(await alphaTab.locator('#pasteNodes').isEnabled(),true,'keyboard copy still works through the Editor-local clipboard without browser clipboard access');

  const bravoTab=await context.newPage();bravoTab.setDefaultTimeout(8000);
  await context.addCookies([{name:'creator',value:'bravo',url:base}]);
  await bravoTab.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);
  await bravoTab.locator('.rail-btn[data-tab="layers"]').click();
  const bravoRow=bravoTab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`);
  await bravoRow.click();
  assert.equal(await bravoTab.evaluate(()=>navigator.clipboard),undefined);
  assert.equal(await bravoTab.locator('#pasteNodes').isDisabled(),true,'Alpha clipboard state is not shared with Bravo despite colliding IDs');
  await bravoTab.keyboard.press('Control+v');
  assert.equal(await bravoTab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).count(),1,'cross-tenant paste leaves Bravo unchanged');
  assert.equal(writes,0,'cross-tenant keyboard paste makes no Save or Publish request');
  await bravoTab.keyboard.press('Control+c');
  await bravoTab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem másolva ezen a webhelyen'));
  assert.equal(await bravoTab.locator('#pasteNodes').isEnabled(),true,'Bravo can still use its own tenant-local clipboard');
  await bravoTab.keyboard.press('Control+v');
  await bravoTab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('1 elem beillesztve a piszkozatba'));
  assert.equal(await bravoTab.locator('#layersTree .layer-row strong').filter({hasText:'Saját réteg másolat'}).count(),1,'Bravo can paste its own layer without browser clipboard access');
  assert.equal(writes,0,'Bravo local paste also stays unsaved');

  // Simulate switching the same browser profile back to Alpha. A full Editor
  // reload must start with an empty in-memory clipboard, not Bravo's snapshot.
  await context.addCookies([{name:'creator',value:'alpha',url:base}]);
  await alphaTab.reload();
  await alphaTab.locator('.rail-btn[data-tab="layers"]').click();
  await alphaTab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).click();
  assert.equal(await alphaTab.locator('#pasteNodes').isDisabled(),true,'switching back to Alpha starts with an empty clipboard');
  await alphaTab.keyboard.press('Control+v');
  assert.equal(await alphaTab.locator(`#layersTree .layer-row[data-node-id="${section.id}"]`).count(),1,'Bravo clipboard state is not restored into Alpha after reload');
  assert.equal(writes,0,'account switching and rejected keyboard paste remain draft-write free');

  // A stale tab must fence all mutation shortcuts after the live owner changes,
  // including the exact Ctrl+C/V/D/S sequence reported in manual acceptance.
  await alphaTab.keyboard.press('Control+c');
  await alphaTab.keyboard.press('Control+v');
  await alphaTab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('beillesztve'));
  await context.addCookies([{name:'creator',value:'bravo',url:base}]);
  await alphaTab.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await alphaTab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Fiók megváltozott'));
  const priorCopies=await alphaTab.locator('#layersTree .layer-row strong').filter({hasText:'Saját réteg másolat'}).count();
  await alphaTab.keyboard.press('Control+c');
  await alphaTab.keyboard.press('Control+v');
  await alphaTab.keyboard.press('Control+d');
  await alphaTab.keyboard.press('Control+s');
  assert.equal(writes,0,'the stale Alpha Editor blocks Save before sending an Editor POST under Bravo');
  assert.equal(await alphaTab.locator('#layersTree .layer-row strong').filter({hasText:'Saját réteg másolat'}).count(),priorCopies,'stale copy, paste and duplicate shortcuts do not mutate the hidden Alpha workspace');
  assert.equal(await alphaTab.locator('#revisionConflict').isVisible(),true,'the stale tab explains why it stopped and offers a reload path');
});
