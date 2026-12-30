import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {createDocument,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

test('failed page selection restores the active page and draft, then retries without Save or Publish',async t=>{
  const pageA=createPage({id:'page-a',name:'A oldal',slug:'a'}),stateA=createEditorState(createDocument(pageA));
  execute(stateA,{type:'element.add',payload:{type:NODE_TYPES.TEXT,props:{text:'Mentett A'}}});
  const nodeA=stateA.selection.primaryId;
  execute(stateA,{type:'element.content.set',payload:{nodeId:nodeA,content:'Mentett A'}});
  execute(stateA,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:stateA.document.pages[pageA.id].rootId,props:{text:'Második A kijelölés'}}});
  const pageAOtherId=stateA.selection.primaryId;
  const pageB=createPage({id:'page-b',name:'B oldal',slug:'b'}),documentB=createDocument(pageB),pageBState=createEditorState(documentB);
  execute(pageBState,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:pageBState.document.pages[pageB.id].rootId,name:'B mobil kijelölés',props:{text:'B mobil kijelölés'}}});
  const pageBNodeId=pageBState.selection.primaryId;
  execute(pageBState,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:pageBState.document.pages[pageB.id].rootId,name:'B visszaállítandó kijelölés',props:{text:'B visszaállítandó kijelölés'}}});
  const pageBRestoreNodeId=pageBState.selection.primaryId,pageBDocument=pageBState.document;
  const pageC=createPage({id:'page-c',name:'C oldal',slug:'c'}),documentC=createDocument(pageC);
  const pageD=createPage({id:'page-d',name:'D oldal',slug:'d'}),documentD=createDocument(pageD);
  const invalidDocument={...structuredClone(pageBDocument),activePageId:'missing-page'};
  const invalidTreeDocument=structuredClone(pageBDocument);delete invalidTreeDocument.pages[pageB.id].nodes[invalidTreeDocument.pages[pageB.id].rootId];
  const invalidRegistryDocument=structuredClone(pageBDocument);invalidRegistryDocument.pages[pageB.id].settings.authoredBreakpoints={version:1,scopes:[{id:'desktop',label:'PRIVATE_REJECTED_REGISTRY_LABEL',maxWidth:100}]};
  let pageBAttempts=0;
  const delayedLoads=new Map(),delayedWaiters=new Map();
  const waitForDelayedLoad=id=>new Promise(resolve=>{
    if(delayedLoads.has(id)){resolve();return}
    const waiters=delayedWaiters.get(id)||[];waiters.push(resolve);delayedWaiters.set(id,waiters);
  });
  const releaseDelayedLoad=id=>{const release=delayedLoads.get(id);delayedLoads.delete(id);release?.()};
  const requests=[],root=resolve(import.meta.dirname,'../../public');
  const json=(res,data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/admin/pages')return json(res,{ok:true,data:url.searchParams.get('archived')==='1'?[]:[
      {id:pageA.id,slug:pageA.slug,title:pageA.name,content:stateA.document,revision:1,isPublished:false},
      {id:pageB.id,slug:pageB.slug,title:pageB.name,content:pageBDocument,revision:1,isPublished:false},
      {id:pageC.id,slug:pageC.slug,title:pageC.name,content:documentC,revision:1,isPublished:false},
      {id:pageD.id,slug:pageD.slug,title:pageD.name,content:documentD,revision:1,isPublished:false}
    ]});
    if(url.pathname==='/api/admin/editor'&&req.method==='GET'){
      const id=url.searchParams.get('pageId');requests.push({method:'GET',id});
      if(id===pageA.id)return json(res,{ok:true,data:{page:{id,document:stateA.document,publishedRevisionId:null},revisions:[{id:'a-r1',version:1}]}});
      if(id===pageC.id||id===pageD.id){
        return await new Promise(resolve=>{
          const document=id===pageC.id?documentC:documentD;
          delayedLoads.set(id,()=>{json(res,{ok:true,data:{page:{id,document,publishedRevisionId:null},revisions:[{id:`${id}-r1`,version:1}]}});resolve()});
          for(const wake of delayedWaiters.get(id)||[])wake();
          delayedWaiters.delete(id);
        });
      }
      pageBAttempts++;
      if(pageBAttempts===1)return json(res,{ok:false,error:{message:'A B oldal most nem érhető el.'}},503);
      if(pageBAttempts===5)return json(res,{ok:false,error:{message:'Denied for account owner@example.invalid; Bearer secret-page-load-probe; pageId=page-b'}},403);
      const document=pageBAttempts===2?invalidDocument:pageBAttempts===3?invalidTreeDocument:pageBAttempts===4?invalidRegistryDocument:pageBDocument;
      return json(res,{ok:true,data:{page:{id,document,publishedRevisionId:null},revisions:[{id:'b-r1',version:1}],...(pageBAttempts===4?{authoredBreakpointsReady:true}: {})}});
    }
    if(url.pathname==='/api/admin/editor'&&req.method==='POST'){
      let body='';for await(const chunk of req)body+=chunk;requests.push({method:'POST',body:JSON.parse(body)});
      return json(res,{ok:true,data:{pageId:pageA.id,version:2,revisionId:'a-r2'}});
    }
    if(url.pathname.startsWith('/api/'))return json(res,{ok:true,data:{items:[],tokens:{},siteName:'Teszt'}});
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),dialogs=[],errors=[];
  let cancelNextConfirm=false;
  editor.setDefaultTimeout(10000);editor.on('pageerror',error=>errors.push(error.message));
  editor.on('dialog',async dialog=>{
    if(dialog.type()==='confirm'&&cancelNextConfirm){cancelNextConfirm=false;dialogs.push('confirm:dismiss');await dialog.dismiss();return}
    dialogs.push(dialog.type());await dialog.accept();
  });
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  await editor.locator(`.node[data-node-id="${nodeA}"]`).click();
  if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').nth(1).click();
  const textField=editor.locator(`.plain-text-editor[data-text-node-id="${nodeA}"]`);
  await textField.fill('A nem mentett helyi piszkozata');
  const assertActiveDraft=async attempt=>{
    await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('betöltési hiba'));
    await editor.waitForFunction(()=>document.querySelector('#pageSelect')?.value==='page-a');
    assert.equal(await textField.inputValue(),'A nem mentett helyi piszkozata',`attempt ${attempt}: the active Inspector draft is retained`);
    assert.match(await editor.locator(`.node[data-node-id="${nodeA}"]`).innerText(),/A nem mentett helyi piszkozata/,`attempt ${attempt}: the Canvas still shows page A`);
    assert.equal(await editor.locator('#pageSelect').inputValue(),'page-a',`attempt ${attempt}: the page selector returns to active page A`);
    assert.equal(requests.some(request=>request.method==='POST'),false,'page-load failure must not Save or Publish the draft');
  };
  cancelNextConfirm=true;
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await editor.waitForFunction(()=>document.querySelector('#pageSelect')?.value==='page-a');
  assert.equal(await textField.inputValue(),'A nem mentett helyi piszkozata');
  assert.equal(requests.filter(request=>request.id===pageB.id).length,0,'cancel does not load the target');
  // Native keyboard selection dispatches a trusted change and may finish its
  // selected-value update after the confirm callback. Exercise that path, not
  // just Playwright's synthetic selectOption helper.
  cancelNextConfirm=true;
  // Deterministically model the Windows native picker late value commit:
  // dispatch only through the trusted keyboard action, and reassert the
  // selected option in the next task after the synchronous confirm returns.
  await editor.locator('#pageSelect').evaluate(select=>select.addEventListener('change',()=>{const attempted=select.value;setTimeout(()=>{select.value=attempted},0)},{capture:true,once:true}));
  await editor.locator('#pageSelect').focus();await editor.keyboard.press('ArrowDown');
  await editor.evaluate(()=>new Promise(resolve=>setTimeout(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)),0)));
  assert.equal(await editor.locator('#pageSelect').inputValue(),pageA.id,'native cancelled selection remains on active page after browser commit');
  assert.equal(requests.filter(request=>request.id===pageB.id).length,0,'native cancel must not load the target');
  assert.equal(await textField.inputValue(),'A nem mentett helyi piszkozata');
  await editor.locator('#undo').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  assert.equal(await editor.locator('#pageSelect').inputValue(),pageA.id,'Undo must not keep the cancelled page selected');
  await editor.locator('#redo').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Nem mentett'));
  assert.equal(await editor.locator('#pageSelect').inputValue(),pageA.id);assert.equal(await textField.inputValue(),'A nem mentett helyi piszkozata');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await assertActiveDraft('network');
  const networkFeedback=await editor.locator('#diagnosticsList').innerText();
  assert.match(networkFeedback,/SANCI-EDITOR-LOAD-E001/,'network failure receives a stable page-load diagnostic');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await assertActiveDraft('malformed-document');
  const malformedFeedback=await editor.locator('#diagnosticsList').innerText();
  assert.match(malformedFeedback,/SANCI-VALID-DOC-E001/,'malformed remote content gets a stable recovery diagnostic');
  assert.doesNotMatch(malformedFeedback,/missing-page|page-b|activePageId/,'diagnostics do not expose rejected document internals or page identifiers');
  assert.match(await editor.locator('#saveStatus').textContent(),/aktuális oldal és a helyi módosítások megmaradnak/,'the live status explains that the current work is still safe');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await assertActiveDraft('malformed-tree');
  assert.equal(await editor.locator('#diagnosticsList .diagnostic-item').filter({hasText:'SANCI-VALID-DOC-E001'}).count(),2,'each rejected malformed response is recorded once with the stable code');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await assertActiveDraft('malformed-authored-registry');
  assert.equal(await editor.locator('#diagnosticsList .diagnostic-item').filter({hasText:'SANCI-VALID-DOC-E001'}).count(),3);
  assert.doesNotMatch(await editor.locator('#diagnosticsList').innerText(),/PRIVATE_REJECTED_REGISTRY_LABEL/);
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await assertActiveDraft('permission-denied');
  const permissionFeedback=await editor.locator('#diagnosticsList').innerText();
  assert.match(permissionFeedback,/SANCI-EDITOR-PERM-E001/,'a 403 receives a stable permission diagnostic');
  assert.match(permissionFeedback,/nincs aktív hozzáférés/i,'the user gets a safe permission recovery explanation');
  assert.doesNotMatch(permissionFeedback,/owner@example\.invalid|secret-page-load-probe|pageId=page-b/i,
    'untrusted API error text cannot expose email, token, or page identifiers in diagnostics');
  assert.doesNotMatch(await editor.locator('#saveStatus').textContent(),/owner@example\.invalid|secret-page-load-probe|pageId=page-b/i,
    'untrusted API error text cannot leak through the live status');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve'&&document.querySelector('#pageSelect')?.value==='page-b');
  assert.equal(await editor.locator('#pageSelect').inputValue(),'page-b','an explicit retry after the failure loads page B');
  assert.doesNotMatch(await editor.locator('.page-canvas').innerText(),/A nem mentett helyi piszkozata/,'the successful retry displays B without leaking A draft content');
  assert.equal(requests.filter(request=>request.method==='GET'&&request.id===pageB.id).length,6);
  assert.equal(requests.filter(request=>request.method==='POST').length,0,'recovery and retry never call Save or Publish implicitly');
  await editor.locator('#pageSelect').selectOption(pageA.id);
  await editor.locator(`.node[data-node-id="${nodeA}"]`).click();
  if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').nth(1).click();
  await textField.fill('A módosítása a megszakított váltás után is megmarad');
  await editor.locator('#pageSelect').selectOption(pageC.id);
  await waitForDelayedLoad(pageC.id);
  cancelNextConfirm=true;
  await editor.locator('#pageSelect').selectOption(pageD.id);
  await editor.waitForFunction(()=>document.querySelector('#pageSelect')?.value==='page-a');
  releaseDelayedLoad(pageC.id);
  await editor.waitForTimeout(25);
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-page-id'),pageA.id,'a later cancelled selection invalidates the previously pending page response');
  assert.equal(await editor.locator('#pageSelect').inputValue(),pageA.id,'the cancelled choice returns the selector to the retained page');
  assert.equal(await textField.inputValue(),'A módosítása a megszakított váltás után is megmarad','the cancelled choice retains the unsaved Inspector draft');
  assert.equal(await editor.locator('#saveStatus').textContent(),'Nem mentett módosítás','cancel recovery keeps the dirty state visible');
  assert.equal(requests.filter(request=>request.method==='POST').length,0,'cancel recovery does not Save or Publish');
  await editor.locator('#pageSelect').selectOption(pageB.id);
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve'&&document.querySelector('#pageSelect')?.value==='page-b');
  await editor.locator('#pageSelect').selectOption(pageC.id);
  await waitForDelayedLoad(pageC.id);
  await editor.locator('#pageSelect').selectOption(pageD.id);
  await waitForDelayedLoad(pageD.id);
  releaseDelayedLoad(pageC.id);
  await editor.waitForTimeout(25);
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-page-id'),pageB.id,'a response for an older in-flight page choice cannot replace the still-active Canvas');
  assert.equal(await editor.locator('#pageSelect').inputValue(),pageD.id,'the latest user choice remains selected while its response is pending');
  releaseDelayedLoad(pageD.id);
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve'&&document.querySelector('#pageSelect')?.value==='page-d');
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-page-id'),pageD.id,'the most recently requested page wins when network responses arrive out of order');
  assert.equal(requests.filter(request=>request.method==='GET'&&request.id===pageC.id).length,2);
  assert.equal(requests.filter(request=>request.method==='GET'&&request.id===pageD.id).length,1);
  assert.equal(requests.filter(request=>request.method==='POST').length,0,'out-of-order page recovery never performs implicit Save or Publish');
  assert.deepEqual(dialogs,['confirm:dismiss','confirm:dismiss','confirm','alert','confirm','alert','confirm','alert','confirm','alert','confirm','alert','confirm','confirm','confirm:dismiss','confirm']);
  assert.deepEqual(errors,[]);

  // A mobile multi-selection is scoped to the page whose nodes it contains.
  // A successful page switch must close that transient mode before rendering
  // the next Page Model; an Escape on the new page must never resurrect stale
  // IDs from the previously active page.
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const mobileErrors=[];mobile.on('pageerror',error=>mobileErrors.push(error.message));
  await mobile.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve'&&document.querySelector('#pageSelect')?.value==='page-a');
  const touch={pointerId:17,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:24,clientY:24};
  const longPressNode=async id=>{
    const node=mobile.locator(`#canvas .node[data-node-id="${id}"]`);
    await node.dispatchEvent('pointerdown',touch);
    await mobile.waitForTimeout(500);
    await node.dispatchEvent('pointerup',{...touch,buttons:0});
    await mobile.waitForTimeout(20);
  };
  const tapNode=async id=>{
    const node=mobile.locator(`#canvas .node[data-node-id="${id}"]`);
    await node.dispatchEvent('pointerdown',touch);
    await node.dispatchEvent('pointerup',{...touch,buttons:0});
    await mobile.waitForTimeout(20);
  };
  await longPressNode(nodeA);
  await tapNode(pageAOtherId);
  assert.equal(await mobile.locator('#mobileSelectionCount').textContent(),'2 elem kijelölve','the mobile fixture starts with a real two-node selection on page A');
  await mobile.locator('#pageSelect').selectOption(pageB.id);
  await mobile.waitForFunction(id=>document.querySelector('.page-canvas')?.getAttribute('data-page-id')===id&&document.querySelector('#saveStatus')?.textContent==='Mentve',pageB.id);
  assert.equal(await mobile.locator('#mobileMultiSelectBar').isHidden(),true,'a successful page switch exits page-scoped mobile multi-select');
  assert.equal(await mobile.locator(`#canvas .node[data-node-id="${nodeA}"],#canvas .node[data-node-id="${pageAOtherId}"]`).count(),0,'page A nodes are absent from page B Canvas');
  assert.equal(await mobile.locator(`#layersTree .layer-row[aria-selected="true"][data-node-id="${nodeA}"],#layersTree .layer-row[aria-selected="true"][data-node-id="${pageAOtherId}"]`).count(),0,'page A selection IDs do not leak into page B Layers');
  await longPressNode(pageBNodeId);
  assert.equal(await mobile.locator('#mobileMultiSelectBar').isHidden(),false,'a new long press can start a fresh selection on page B');
  if(await mobile.locator('#rightDock').evaluate(dock=>dock.classList.contains('closed')))await mobile.locator('#openInspector').click();
  assert.equal(await mobile.locator(`#canvas .node[data-node-id="${pageBNodeId}"]`).evaluate(node=>node.classList.contains('selected')),true,'page B Canvas reflects the fresh page-local selection');
  assert.equal(await mobile.locator(`#layersTree .layer-row[data-node-id="${pageBNodeId}"]`).getAttribute('aria-selected'),'true','page B Layers reflects the fresh page-local selection');
  assert.equal(await mobile.locator('#inspectorBody .inspector-selection b').textContent(),'B mobil kijelölés','the Inspector follows page B rather than the previous page selection');
  await mobile.keyboard.press('Escape');
  assert.equal(await mobile.locator('#mobileMultiSelectBar').isHidden(),true,'Escape cancels only the current page B selection');
  assert.equal(await mobile.locator(`#layersTree .layer-row[aria-selected="true"][data-node-id="${nodeA}"],#layersTree .layer-row[aria-selected="true"][data-node-id="${pageAOtherId}"]`).count(),0,'Escape cannot restore stale page A selection IDs');
  assert.equal(requests.filter(request=>request.method==='POST').length,0,'page-scoped mobile selection and Escape do not Save or Publish');
  await mobile.locator('#mobileBackdrop').click({position:{x:10,y:15}});
  await mobile.locator(`#canvas .node[data-node-id="${pageBNodeId}"]`).click();
  assert.deepEqual(await mobile.locator('#canvas .node.selected').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId)),[pageBNodeId]);
  await longPressNode(pageBRestoreNodeId);
  assert.equal(await mobile.locator('#mobileSelectionCount').textContent(),'1 elem kijelölve','long press enters mobile multi-select while keeping its original selection snapshot');
  await mobile.keyboard.press('Escape');
  assert.deepEqual(await mobile.locator('#canvas .node.selected').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId)),[pageBNodeId],'Escape restores the selection that existed before mobile multi-select began');
  assert.equal(await mobile.locator('#mobileMultiSelectBar').isHidden(),true,'Escape exits mobile multi-select after restoring the prior selection');
  assert.equal(requests.filter(request=>request.method==='POST').length,0,'restoring the prior mobile selection remains local and unsaved');
  assert.deepEqual(mobileErrors,[]);
});
