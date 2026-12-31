import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

test('QA-W2-01 root and Accordion keep empty fallback, full Undo/Redo and the Save/reload/Preview/Publish boundary',async t=>{
  const state=createEditorState(createDocument(undefined,{modern:true}));
  const pageId=state.document.activePageId,rootId=activePage(state).rootId;
  execute(state,{type:'root.appearance.enable',payload:{nodeId:rootId}});
  execute(state,{type:'element.add',payload:{type:'accordion',parentId:rootId,name:'Kérdések',authored:true}});
  const accordionId=state.selection.primaryId;
  execute(state,{type:'content.properties.set',payload:{nodeId:accordionId,patch:{ariaLabel:'Kezdeti kérdések',items:[
    {title:'Első kérdés',text:'Első válasz'},
    {title:'Második kérdés',text:'Második válasz'}
  ],openFirst:true}}});
  let searchId=null,buttonId=null;
  let draft=structuredClone(state.document),published=structuredClone(draft),version=1;
  const previewBinding='a'.repeat(64);
  const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'qa-w2-01',title:'QA W2 01',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let raw='';for await(const chunk of req)raw+=chunk;
      const request=JSON.parse(raw);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'qa-w2-01',title:'QA W2 01',description:'',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId],...(url.searchParams.get('preview')==='1'?{preview:{pageId,revision:version,binding:previewBinding}}:{})}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'QA W2 01'}});
    const path=url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+path);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{let data=await readFile(file);if(url.pathname.startsWith('/p/'))data=Buffer.from(String(data).replace('</head>',`<meta name="sanci-draft-binding" content="${previewBinding}"><meta name="sanci-draft-page-id" content="${pageId}"></head>`));res.setHeader('content-type',{'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(data)}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{try{await browser.close()}finally{server.closeAllConnections();if(server.listening)await new Promise(done=>server.close(done))}});
  const base='http://127.0.0.1:'+server.address().port;
  const editor=await browser.newPage({viewport:{width:1440,height:900}}),visitor=await browser.newPage({viewport:{width:1440,height:900}});
  editor.setDefaultTimeout(15000);visitor.setDefaultTimeout(15000);
  editor.on('pageerror',error=>errors.push('editor: '+error.message));visitor.on('pageerror',error=>errors.push('visitor: '+error.message));
  const canvasNode=id=>editor.locator('.node[data-node-id="'+id+'"]');
  const publicNode=id=>visitor.locator('[data-node-id="'+id+'"]');
  const select=async(id,tab=1)=>{await canvasNode(id).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').nth(tab).click()};
  const group=async name=>{const title=editor.locator('.inspector-group-title').filter({hasText:name});if(await title.getAttribute('aria-expanded')==='false')await title.click()};
  const assertEmptyEditor=async width=>{
    const device=width>=1000?'desktop':width>=600?'tablet':'mobile';
    const preset=editor.locator('.canvas-device-btn[data-device="'+device+'"]');
    if(!await preset.evaluate(el=>el.classList.contains('active')))await preset.click();
    assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),width,`${device} Editor viewport uses the exact requested width`);
    assert.equal(await canvasNode(rootId).count(),1,`${width}px Canvas keeps its root as the empty-page fallback`);
    assert.equal(await canvasNode(searchId).count(),0,`${width}px Canvas has no deleted Search child`);
    assert.equal(await canvasNode(buttonId).count(),0,`${width}px Canvas has no deleted Button child`);
    assert.equal(await canvasNode(accordionId).count(),0,`${width}px Canvas has no deleted Accordion child`);
    assert.equal(await editor.locator('#canvasEmpty').isVisible(),false,`${width}px a valid empty root remains a blank Canvas instead of showing the initial-page placeholder`);
  };
  const assertPublicEmpty=async width=>{
    await visitor.setViewportSize({width,height:900});await visitor.reload();
    await visitor.getByText('Az oldalnak még nincs tartalma.').waitFor();
    assert.equal(await visitor.locator('#content-canvas [data-node-id]').count(),0,`${width}px public page has no stale node output`);
    assert.equal((await visitor.locator('#content-canvas').innerText()).trim(),'Az oldalnak még nincs tartalma.',`${width}px public renderer keeps its safe empty-page fallback`);
  };

  await editor.goto(base+'/editor-v2/index.html');await visitor.goto(base+'/p/qa-w2-01');
  const root=canvasNode(rootId),publicRoot=visitor.locator('#content-canvas');
  assert.equal(await editor.locator('#canvasEmpty').isVisible(),false,'populated page does not display the empty Canvas fallback');
  assert.equal(await publicNode(searchId).count(),0,'the untouched published snapshot starts without the draft Search child');assert.equal(await publicNode(accordionId).count(),1);
  assert.equal(await canvasNode(accordionId).locator('details').first().evaluate(el=>el.open),true,'Accordion opens its first details panel for the child-content check');
  assert.match(await canvasNode(accordionId).locator('details').first().innerText(),/Első válasz/,'Canvas keeps the child content inside the open details panel');
  assert.equal(await publicNode(accordionId).locator('details').first().evaluate(el=>el.open),true,'public renderer preserves the authored open details panel');
  assert.match(await publicNode(accordionId).locator('details').first().innerText(),/Első válasz/,'public renderer keeps the same child content');

  // Use the real palette while Accordion is selected. New Search must become a child in the open details panel.
  await select(accordionId);await editor.locator('.tool-rail [data-tab="elements"]').click();
  await editor.locator('#elementSearch').fill('keresés');
  const searchBefore=await editor.locator('.node[data-content-type="search"]').evaluateAll(els=>els.map(el=>el.dataset.nodeId));
  await editor.locator('#elementList [data-palette-add-type="search"]').first().click();
  await editor.waitForFunction(before=>[...document.querySelectorAll('.node[data-content-type="search"]')].some(el=>!before.includes(el.dataset.nodeId)),searchBefore);
  searchId=await editor.locator('.node[data-content-type="search"]').evaluate(el=>el.dataset.nodeId);
  const nestedSearch=canvasNode(accordionId).locator('.creator-accordion details[open] .node[data-node-id="'+searchId+'"]');
  assert.equal(await nestedSearch.count(),1,'palette insertion adds Search to the selected Accordion details panel');
  assert.equal(await canvasNode(searchId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),accordionId,'Search has the Accordion Page Model node as its parent');

  // A second child is added beside the Accordion, then moved into it with the native Layers indent command.
  await select(rootId,0);await editor.locator('.tool-rail [data-tab="elements"]').click();
  await editor.locator('#elementSearch').fill('gomb');
  const buttonBefore=await editor.locator('.node[data-content-type="button"]').evaluateAll(els=>els.map(el=>el.dataset.nodeId));
  await editor.locator('#elementList [data-palette-add-type="button"]').first().click();
  await editor.waitForFunction(before=>[...document.querySelectorAll('.node[data-content-type="button"]')].some(el=>!before.includes(el.dataset.nodeId)),buttonBefore);
  buttonId=await editor.locator('.node[data-content-type="button"]').evaluate(el=>el.dataset.nodeId);
  assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),rootId,'new Button starts as the selected root child');
  await select(buttonId,0);await editor.locator('.tool-rail [data-tab="layers"]').click();
  const indent=editor.locator('#indentLayer');assert.equal(await indent.isEnabled(),true,'Layers enables indent into the preceding Accordion container');
  await indent.click();
  assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),accordionId,'Layers indent reparents Button into Accordion');
  assert.equal(await canvasNode(accordionId).locator('.creator-accordion details[open] .node[data-node-id="'+buttonId+'"]').count(),1,'indented Button appears inside the open details panel');
  const buttonRow=editor.locator('.layer-row[data-node-id="'+buttonId+'"]'),accordionRow=editor.locator('.layer-row[data-node-id="'+accordionId+'"]');
  await editor.locator('#undo').click();assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),rootId,'Undo reverses the Layers indent');
  await buttonRow.press('Alt+ArrowRight');assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),accordionId,'Alt+Right reindents Button into the Accordion');
  assert.equal(await accordionRow.getAttribute('aria-expanded'),'true','the Accordion layer exposes its child after keyboard indent');
  await editor.locator('#undo').click();assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),rootId,'Undo reverses the keyboard indent');
  await buttonRow.dragTo(accordionRow);assert.equal(await canvasNode(buttonId).evaluate(el=>el.parentElement.closest('.node')?.dataset.nodeId),accordionId,'pointer drag reparents Button into the Accordion');
  await select(buttonId);const buttonHref=editor.getByLabel('Hivatkozás',{exact:true});await buttonHref.fill('/p/qa-w2-01');await buttonHref.press('Tab');

  // Root appearance is a real Inspector command and its full history is reversible.
  await select(rootId,0);await group('Háttér');
  const rootColor=editor.locator('[data-property-id="background.color"] input[type="text"]');
  await rootColor.fill('#123456');await rootColor.press('Tab');
  const color=()=>root.evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.equal(await color(),'rgb(18, 52, 86)');
  await editor.locator('#undo').click();assert.notEqual(await color(),'rgb(18, 52, 86)','Undo restores the prior root appearance');
  await editor.locator('#redo').click();assert.equal(await color(),'rgb(18, 52, 86)','Redo restores the authored root appearance');

  // Accordion naming is edited in the real Inspector; Undo and Redo restore the exact authored value.
  await select(accordionId);
  const accordionName=editor.getByLabel('Harmonikacsoport elnevezése',{exact:true});
  await accordionName.fill('Súgó és válaszok');
  assert.equal(await canvasNode(accordionId).getByRole('group',{name:'Súgó és válaszok'}).count(),1);
  await editor.locator('#undo').click();assert.equal(await canvasNode(accordionId).getByRole('group',{name:'Kezdeti kérdések'}).count(),1,'Undo restores the original Accordion group name');
  await editor.locator('#redo').click();assert.equal(await canvasNode(accordionId).getByRole('group',{name:'Súgó és válaszok'}).count(),1,'Redo restores the edited Accordion group name');

  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'Save remains a draft-only operation');
  assert.equal(draft.pages[pageId].nodes[rootId].responsive.desktop.backgroundColor,'#123456');
  assert.equal(draft.pages[pageId].nodes[accordionId].props.ariaLabel,'Súgó és válaszok');
  assert.equal(draft.pages[pageId].nodes[searchId].parentId,accordionId,'Save persists the nested parent reference');
  assert.ok(draft.pages[pageId].nodes[accordionId].children.includes(searchId),'Save persists Search in the Accordion child list');
  assert.equal(draft.pages[pageId].nodes[buttonId].parentId,accordionId,'Save persists the indented Button parent reference');
  await visitor.reload();
  assert.notEqual(await publicRoot.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 52, 86)','draft Save does not change the published root');
  assert.equal(await publicNode(accordionId).getByRole('group',{name:'Kezdeti kérdések'}).count(),1,'draft Save leaves the published Accordion unchanged');
  assert.equal(await publicNode(searchId).count(),0,'draft Save leaves the Search child private');
  assert.equal(await publicNode(buttonId).count(),0,'draft Save leaves the Button child private');
  await editor.reload();
  await select(accordionId);
  assert.equal(await editor.getByLabel('Harmonikacsoport elnevezése',{exact:true}).inputValue(),'Súgó és válaszok','reload restores the saved Accordion draft');
  assert.equal(await color(),'rgb(18, 52, 86)','reload restores the saved root appearance');
  const previewPopup=editor.waitForEvent('popup');await editor.locator('#preview').click();
  const preview=await previewPopup;await preview.waitForLoadState('domcontentloaded');
  const previewFrame=preview.frameLocator('.preview-viewport');
  try{await previewFrame.locator('#content-canvas[data-node-id="'+rootId+'"]').waitFor({state:'attached'})}
  catch(error){const state=await preview.evaluate(()=>({url:location.href,title:document.title,body:document.body.innerText,frames:Array.from(document.querySelectorAll('iframe')).map(frame=>frame.src)}));throw new Error(`Saved Preview failed to render: ${error.message}; ${JSON.stringify(state)}`)}
  const previewRoot=await previewFrame.locator('#content-canvas').evaluate(el=>({color:getComputedStyle(el).backgroundColor,style:el.getAttribute('style'),nodeId:el.dataset.nodeId,classes:el.className}));
  assert.equal(previewRoot.color,'rgb(18, 52, 86)',`Safe Preview renders the saved root appearance: ${JSON.stringify(previewRoot)}`);
  assert.equal(await previewFrame.locator('[data-node-id="'+accordionId+'"]').getByRole('group',{name:'Súgó és válaszok'}).count(),1,'Safe Preview renders the saved Accordion name');
  assert.equal(await previewFrame.locator('[data-node-id="'+accordionId+'"]').locator('details').first().evaluate(el=>el.open),true,'Safe Preview keeps the first details panel open');
  assert.match(await previewFrame.locator('[data-node-id="'+accordionId+'"]').locator('details').first().innerText(),/Első válasz/,'Safe Preview retains the child text in details');
  assert.equal(await previewFrame.locator('[data-node-id="'+accordionId+'"]').locator('details[open] [data-node-id="'+searchId+'"]').count(),1,'Safe Preview places the saved Search child inside Accordion details');
  assert.equal(await previewFrame.locator('[data-node-id="'+accordionId+'"]').locator('details[open] [data-node-id="'+buttonId+'"]').count(),1,'Safe Preview places the indented Button child inside Accordion details');
  await preview.close();

  await editor.locator('#publish').click();try{await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'))}catch(error){const state=await editor.evaluate(()=>({status:document.querySelector('#saveStatus')?.textContent,publishDisabled:document.querySelector('#publish')?.disabled,alert:document.querySelector('[role="alert"]')?.textContent}));throw new Error(`Publish failed: ${error.message}; ${JSON.stringify(state)}; posts=${posts.length}; errors=${JSON.stringify(errors)}`)}
  assert.equal(posts.at(-1).publish,true,'Publish is a separate explicit operation');
  for(const width of [1440,768,390]){
    await visitor.setViewportSize({width,height:900});await visitor.reload();
    assert.equal(await publicRoot.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 52, 86)',`${width}px public root reflects the published Inspector value`);
    assert.equal(await publicNode(accordionId).getByRole('group',{name:'Súgó és válaszok'}).count(),1,`${width}px public Accordion reflects the published name`);
    assert.deepEqual(await publicNode(accordionId).locator('summary').allTextContents(),['Első kérdés','Második kérdés'],`${width}px public Accordion retains both child rows`);
    assert.equal(await publicNode(accordionId).locator('details').first().evaluate(el=>el.open),true,`${width}px public details panel remains open`);
    assert.match(await publicNode(accordionId).locator('details').first().innerText(),/Első válasz/,`${width}px public details panel retains its child content`);
    assert.equal(await publicNode(accordionId).locator('details[open] [data-node-id="'+searchId+'"]').count(),1,`${width}px public Accordion keeps its Search child inside the open panel`);
    assert.equal(await publicNode(accordionId).locator('details[open] [data-node-id="'+buttonId+'"]').count(),1,`${width}px public Accordion keeps its Button child inside the open panel`);
  }

  // Delete the nested Search and then its Accordion through the Inspector; prove full descendant and history behavior.
  for(const id of [searchId,buttonId,accordionId]){
    await select(id);const remove=editor.locator('.inspector-actions .danger-action');
    const accepted=editor.waitForEvent('dialog').then(dialog=>dialog.accept());
    await remove.click();await accepted;
    assert.equal(await canvasNode(id).count(),0,`Inspector deletion removes ${id} locally`);
    await editor.locator('#undo').click();assert.equal(await canvasNode(id).count(),1,`Undo restores ${id}`);
    await editor.locator('#redo').click();assert.equal(await canvasNode(id).count(),0,`Redo removes ${id} again`);
  }
  for(const width of [1440,768,390])await assertEmptyEditor(width);
  assert.equal(await canvasNode(rootId).getAttribute('data-node-id'),rootId,'empty Canvas root remains present and selectable');

  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'empty page is saved as a draft before publishing');
  assert.deepEqual(draft.pages[pageId].nodes[rootId].children,[],'Save persists the intentional empty root');
  await editor.reload();
  for(const width of [1440,768,390])await assertEmptyEditor(width);
  await visitor.reload();assert.equal(await publicNode(accordionId).count(),1,'saving the empty draft leaves the prior published page intact');

  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true,'the empty fallback is published only by explicit Publish');
  for(const width of [1440,768,390])await assertPublicEmpty(width);
  assert.deepEqual(errors,[],'root and Accordion lifecycle has no browser errors');
});
