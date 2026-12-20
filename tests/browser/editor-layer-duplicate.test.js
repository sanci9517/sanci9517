import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const publicRoot=resolve(import.meta.dirname,'../../public');

test('Layers exposes one-step subtree duplication as an undoable draft action',async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId],rootId=page.rootId;
  const section=createNode(NODE_TYPES.SECTION,{name:'Másolási próba',parentId:rootId});
  const text=createNode(NODE_TYPES.TEXT,{name:'Beágyazott szöveg',parentId:section.id,props:{text:'A klónozott szöveg'}});
  const tabs=createNode(NODE_TYPES.TABS,{name:'Belső fülek',parentId:section.id,props:{items:[{title:'Első fül'}]}});
  const action=createNode(NODE_TYPES.BUTTON,{name:'Belső hivatkozás',parentId:section.id,props:{text:'Fülre ugrás',href:''},metadata:{contentVersion:1}});
  action.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:tabs.id,itemIndex:0}];
  const image=createNode(NODE_TYPES.IMAGE,{name:'Webhely média',parentId:section.id,props:{src:'/media/asset-123',mediaAssetId:'asset-123'}});
  section.children.push(text.id,tabs.id,action.id,image.id);
  const locked=createNode(NODE_TYPES.SECTION,{name:'Zárolt',parentId:rootId});locked.locked=true;
  const lockedChild=createNode(NODE_TYPES.TEXT,{name:'Zárolt gyermek',parentId:locked.id});
  locked.children.push(lockedChild.id);
  for(const node of [section,text,tabs,action,image,locked,lockedChild])page.nodes[node.id]=node;
  page.nodes[rootId].children.push(section.id,locked.id);

  let draft=structuredClone(document),published=structuredClone(document),version=1;
  const posts=[],errors=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'hierarchy-duplicate',title:'Hierarchy duplicate',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(request.document);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'hierarchy-duplicate',title:'Hierarchy duplicate',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Hierarchy duplicate test'}});
    const asset=url.pathname==='/p/hierarchy-duplicate'?'/visual-page.html':url.pathname;
    const file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(10000);tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);
  await tab.locator('.rail-btn[data-tab="layers"]').click();

  assert.equal(await tab.locator(`.layer-duplicate[data-node-id="${rootId}"]`).count(),0,'the page root cannot be duplicated as an element');
  assert.equal(await tab.locator(`.layer-duplicate[data-node-id="${locked.id}"]`).isDisabled(),true,'a locked layer cannot be duplicated');
  assert.equal(await tab.locator(`.layer-duplicate[data-node-id="${lockedChild.id}"]`).isDisabled(),true,'an effectively locked descendant cannot be duplicated');
  const duplicate=tab.getByRole('button',{name:'Réteg másolása: Másolási próba'});
  assert.equal(await duplicate.count(),1,'each authored non-root layer exposes a discoverable duplicate action');
  assert.equal(await duplicate.isEnabled(),true);
  const desktopBounds=await duplicate.boundingBox();assert.ok(desktopBounds.width>=32&&desktopBounds.height>=36,'desktop duplicate control has a visible pointer target');

  await duplicate.focus();await tab.keyboard.press('Enter');
  const cloneRow=tab.locator('#layersTree .layer-row').filter({has:tab.locator('strong',{hasText:'Másolási próba másolat'})});
  await cloneRow.waitFor();
  const cloneId=await cloneRow.getAttribute('data-node-id');
  assert.ok(cloneId&&cloneId!==section.id,'the duplicate receives a new root ID');
  assert.equal(posts.length,0,'one-step duplication changes only the local Page Model draft');
  assert.equal(await tab.locator('#saveStatus').textContent(),'A réteg és al-fája bekerült a piszkozatba — mentés szükséges.');

  await tab.locator('#undo').click();await cloneRow.waitFor({state:'detached'});
  await tab.locator('#redo').click();await cloneRow.waitFor();
  assert.equal(posts.length,0,'Undo and Redo remain local and never save or publish');
  await tab.setViewportSize({width:390,height:844});
  const mobileDuplicate=tab.locator(`.layer-duplicate[data-node-id="${section.id}"]`);
  await tab.waitForFunction(nodeId=>{const button=document.querySelector(`.layer-duplicate[data-node-id="${CSS.escape(nodeId)}"]`),bounds=button?.getBoundingClientRect();return bounds?.width>=44&&bounds?.height>=44},section.id);
  const mobileBounds=await mobileDuplicate.boundingBox();
  assert.ok(mobileBounds.width>=44&&mobileBounds.height>=44,`the duplicate action keeps a touch-sized mobile hit target: ${JSON.stringify(mobileBounds)}`);
  assert.equal(await mobileDuplicate.isEnabled(),true);

  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false,'Save persists the duplicate to the draft only');
  assert.equal(published.pages[pageId].nodes[cloneId],undefined,'the public snapshot remains unchanged until Publish');
  const savedClone=draft.pages[pageId].nodes[cloneId];
  assert.ok(savedClone,'the duplicated subtree was stored in the Page Model');
  assert.equal(savedClone.children.length,4,'the complete nested subtree is copied');
  const clones=savedClone.children.map(id=>draft.pages[pageId].nodes[id]);
  assert.ok(clones.every(node=>node&&![text.id,tabs.id,action.id,image.id].includes(node.id)),'each copied descendant gets a new ID');
  const clonedTabs=clones.find(node=>node.type===NODE_TYPES.TABS),clonedAction=clones.find(node=>node.type===NODE_TYPES.BUTTON),clonedImage=clones.find(node=>node.type===NODE_TYPES.IMAGE);
  assert.ok(clonedTabs&&clonedAction&&clonedImage);
  assert.equal(clonedAction.interactions[0].targetId,clonedTabs.id,'internal action targets follow their duplicated subtree node');
  assert.equal(clonedImage.props.mediaAssetId,'asset-123','same-site media references are preserved without copying the underlying asset');
  assert.equal(published.pages[pageId].nodes[section.id].children.length,4,'the original published subtree remains unchanged');

  await tab.reload();
  if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await tab.locator(`.layer-row[data-node-id="${cloneId}"]`).waitFor();
  assert.equal(published.pages[pageId].nodes[cloneId],undefined,'draft reload does not publish the duplicate');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true,'Publish remains a distinct explicit operation');
  assert.ok(published.pages[pageId].nodes[cloneId],'only explicit Publish updates the public Page Model snapshot');
  const publicTab=await browser.newPage({viewport:{width:390,height:844}});publicTab.on('pageerror',error=>errors.push(error.message));
  await publicTab.goto(`http://127.0.0.1:${server.address().port}/p/hierarchy-duplicate`);
  await publicTab.locator('.visual-editor-node').filter({hasText:'A klónozott szöveg'}).last().waitFor();
  assert.equal(await publicTab.locator('.visual-editor-node').evaluateAll(nodes=>nodes.filter(node=>node.textContent.trim()==='A klónozott szöveg').length),2,'publishing reveals both the original and its new copy');
  assert.deepEqual(errors,[]);
});

for(const width of [390,1366])test(`group and ungroup retain save/publish separation at ${width}px`,async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId],rootId=page.rootId;
  const first=createNode(NODE_TYPES.TEXT,{name:'Első csoporttag',parentId:rootId,props:{text:'Első publikus szöveg'}});
  const second=createNode(NODE_TYPES.TEXT,{name:'Második csoporttag',parentId:rootId,props:{text:'Második publikus szöveg'}});
  const third=createNode(NODE_TYPES.TEXT,{name:'Harmadik csoporttag',parentId:rootId,props:{text:'Harmadik publikus szöveg'}});
  page.nodes[first.id]=first;page.nodes[second.id]=second;page.nodes[third.id]=third;page.nodes[rootId].children.push(first.id,second.id,third.id);
  let draft=structuredClone(document),published=structuredClone(document),version=1;
  const posts=[],errors=[],publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'hierarchy-group',title:'Hierarchy group',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(request.document);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'hierarchy-group',title:'Hierarchy group',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Hierarchy group test'}});
    const asset=url.pathname==='/p/hierarchy-group'?'/visual-page.html':url.pathname,file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`,mobile=width<=850,editor=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  const openLayers=async(reload=false)=>{if(reload)await editor.reload();try{await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function')}catch(error){throw new Error(`${error.message}; browser errors: ${errors.join(' | ')||'none'}`,{cause:error})}await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));};
  await editor.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);await openLayers();
  const firstRow=editor.locator(`.layer-row[data-node-id="${first.id}"]`),secondRow=editor.locator(`.layer-row[data-node-id="${second.id}"]`),thirdRow=editor.locator(`.layer-row[data-node-id="${third.id}"]`);
  await firstRow.click();await thirdRow.press('Control+Space');
  await editor.waitForFunction(id=>document.querySelector(`.layer-row[data-node-id="${CSS.escape(id)}"]`)?.getAttribute('aria-selected')==='true',third.id);
  assert.equal(await editor.locator('#groupSelection').isDisabled(),true,'non-adjacent layers cannot be grouped because that would change public stacking order');
  assert.equal(await editor.locator('#wrapSelection').isDisabled(),true,'non-adjacent layers cannot be wrapped out of public stacking order');
  assert.equal(await editor.locator('#mobileGroup').isDisabled(),true,'the mobile group action follows the same layer-order guard');
  assert.equal(await editor.locator('#mobileWrap').isDisabled(),true,'the mobile wrapper action follows the same layer-order guard');
  await thirdRow.press('Control+Space');await secondRow.press('Control+Space');
  await editor.waitForFunction(id=>document.querySelector(`.layer-row[data-node-id="${CSS.escape(id)}"]`)?.getAttribute('aria-selected')==='true',second.id);
  const groupButton=editor.locator('#groupSelection');assert.equal(await groupButton.isEnabled(),true);
  await groupButton.click();
  const groupRow=editor.locator('.layer-row.active'),groupId=await groupRow.getAttribute('data-node-id');
  assert.ok(groupId&&groupId!==first.id&&groupId!==second.id);assert.equal(posts.length,0,'grouping is a local draft edit');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.deepEqual(draft.pages[pageId].nodes[groupId].children,[first.id,second.id]);
  assert.equal(published.pages[pageId].nodes[groupId],undefined,'Save does not change the public snapshot');
  await openLayers(true);await editor.locator(`.layer-row[data-node-id="${groupId}"]`).waitFor();
  assert.deepEqual(draft.pages[pageId].nodes[groupId].children,[first.id,second.id],'reload restores the saved group and exact child order');
  let publicPage=await browser.newPage({viewport:{width,height:900}});publicPage.on('pageerror',error=>errors.push(error.message));
  await publicPage.goto(`${base}/p/hierarchy-group`);
  const publicFirst=publicPage.getByText('Első publikus szöveg',{exact:true}),publicSecond=publicPage.getByText('Második publikus szöveg',{exact:true});
  await publicFirst.waitFor();await publicSecond.waitFor();
  assert.equal(await publicFirst.evaluate(el=>el.parentElement.classList.contains('visual-card')),false,'the public page remains ungrouped until Publish');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicPage.reload();await publicPage.waitForFunction(()=>document.querySelectorAll('.visual-editor-node').length>=3);
  assert.equal(await publicFirst.evaluate(el=>el.parentElement.classList.contains('visual-card')),true,'explicit Publish renders children inside the new public group');
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true);

  await editor.locator(`.layer-row[data-node-id="${groupId}"]`).click();
  const ungroupButton=editor.locator('#ungroupSelection');assert.equal(await ungroupButton.isEnabled(),true);
  await ungroupButton.click();try{await editor.locator(`.layer-row[data-node-id="${groupId}"]`).waitFor({state:'detached'})}catch(error){throw new Error(`${error.message}; status=${await editor.locator('#saveStatus').textContent()}; errors=${errors.join(' | ')||'none'}; buttonDisabled=${await ungroupButton.isDisabled()}`,{cause:error})}assert.equal(await editor.locator(`.layer-row[data-node-id="${groupId}"]`).count(),0);assert.equal(posts.length,2,'ungroup is a local draft edit');
  await editor.locator(mobile?'#mobileUndo':'#undo').click();await editor.locator(`.layer-row[data-node-id="${groupId}"]`).waitFor();
  await editor.locator(mobile?'#mobileRedo':'#redo').click();await editor.locator(`.layer-row[data-node-id="${groupId}"]`).waitFor({state:'detached'});
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,3);assert.equal(posts[2].publish,false);assert.equal(draft.pages[pageId].nodes[groupId],undefined);assert.ok(published.pages[pageId].nodes[groupId],'Save of ungroup remains private');
  await openLayers(true);
  await editor.locator(`.layer-row[data-node-id="${first.id}"]`).waitFor();assert.equal(await editor.locator(`.layer-row[data-node-id="${groupId}"]`).count(),0,'reload retains the saved ungroup');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,4);assert.equal(posts[3].publish,true);assert.equal(published.pages[pageId].nodes[groupId],undefined);
  await publicPage.reload();await publicPage.waitForFunction(()=>document.querySelectorAll('.visual-editor-node').length>=2);
  assert.equal(await publicFirst.evaluate(el=>el.parentElement.classList.contains('visual-card')),false,'published ungroup renders the children as siblings');
  if(mobile){
    const touch={pointerId:91,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:20,clientY:20};
    await firstRow.dispatchEvent('pointerdown',touch);await editor.waitForTimeout(500);await editor.locator('#mobileMultiSelectBar:not([hidden])').waitFor();await firstRow.dispatchEvent('pointerup',{...touch,buttons:0});
    await secondRow.dispatchEvent('pointerdown',{...touch,pointerId:92});await secondRow.dispatchEvent('pointerup',{...touch,pointerId:92,buttons:0});
    await editor.waitForFunction(()=>document.querySelector('#mobileSelectionCount')?.textContent==='2 elem kijelölve');
  }else{await firstRow.click();await secondRow.press('Control+Space')}
  assert.equal(await editor.locator('#wrapSelection').isEnabled(),true,'contiguous siblings expose the desktop wrapper action');
  assert.equal(await editor.locator('#mobileWrap').isEnabled(),true,'the touch multi-select bar exposes the same valid wrapper action');
  const wrapButton=editor.locator(mobile?'#mobileWrap':'#wrapSelection');
  await wrapButton.click();
  const wrapperRow=editor.locator('.layer-row.active'),wrapperId=await wrapperRow.getAttribute('data-node-id');
  assert.ok(wrapperId&&wrapperId!==first.id&&wrapperId!==second.id);
  assert.equal(posts.length,4,'wrapping only edits the local draft');
  if(mobile){await editor.locator('#mobileMultiDone').click();await editor.locator('#mobileMultiSelectBar').waitFor({state:'hidden'})}
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,5);assert.equal(posts[4].publish,false);assert.ok(published.pages[pageId].nodes[wrapperId]===undefined,'Save does not publish the wrapper');
  assert.equal(draft.pages[pageId].nodes[wrapperId].type,NODE_TYPES.CONTAINER);
  assert.deepEqual(draft.pages[pageId].nodes[wrapperId].children,[first.id,second.id]);
  await openLayers(true);await editor.locator(`.layer-row[data-node-id="${wrapperId}"]`).waitFor();
  assert.deepEqual(draft.pages[pageId].nodes[wrapperId].children,[first.id,second.id],'reload preserves wrapper and child stacking order');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,6);assert.equal(posts[5].publish,true);assert.deepEqual(published.pages[pageId].nodes[wrapperId].children,[first.id,second.id]);
  assert.deepEqual(errors,[]);
});

test('layer lock control uses canonical draft lock, ancestor guard, history and accessible focus',async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId],rootId=page.rootId;
  const section=createNode(NODE_TYPES.SECTION,{name:'Zárolható csoport',parentId:rootId});
  const child=createNode(NODE_TYPES.TEXT,{name:'Gyermek szövege',parentId:section.id,props:{text:'Publikus tartalom'}});
  section.children.push(child.id);page.nodes[rootId].children.push(section.id);page.nodes[section.id]=section;page.nodes[child.id]=child;
  let draft=structuredClone(document),published=structuredClone(document),version=1;
  const posts=[],errors=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'hierarchy-lock',title:'Lock',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(request.document);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'hierarchy-lock',title:'Lock',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Hierarchy lock test'}});
    const asset=url.pathname==='/p/hierarchy-lock'?'/visual-page.html':url.pathname;
    const file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(10000);tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const row=id=>tab.locator(`.layer-row[data-node-id="${id}"]`);
  const lock=id=>tab.locator(`.layer-lock-toggle[data-node-id="${id}"]`);
  const inspectorLock=tab.locator('.inspector-lock-toggle');
  await row(section.id).click();
  assert.equal(await lock(rootId).count(),0,'root cannot be locked through layer actions');
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'false');
  await lock(section.id).focus();await tab.keyboard.press('Enter');
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'true');
  assert.equal(await lock(section.id).evaluate(el=>document.activeElement===el),true,'keyboard focus is restored to the toggled control');
  assert.equal(await row(section.id).getAttribute('draggable'),'false');
  if(!(await row(child.id).count()))await tab.getByRole('button',{name:'Mind kinyit'}).click();
  assert.equal(await row(child.id).getAttribute('draggable'),'false');
  assert.equal(await lock(child.id).isDisabled(),true,'an ancestor lock cannot be overridden by a child action');
  assert.equal(await inspectorLock.isChecked(),true,'Inspector reflects the same canonical lock');
  assert.equal(await lock(section.id).isEnabled(),true,'an explicitly locked layer can be unlocked directly');
  assert.equal(await inspectorLock.isEnabled(),true);
  await tab.locator('#undo').click();
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'false');
  assert.equal(await row(child.id).getAttribute('draggable'),'true');
  await tab.locator('#redo').click();
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'true');
  if(await tab.locator('#rightDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#openInspector').click();
  await inspectorLock.uncheck();
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'false','Inspector unlock also updates the direct Layers control');
  await lock(child.id).click();
  await row(section.id).click();
  assert.equal(await tab.locator(`.layer-duplicate[data-node-id="${section.id}"]`).isDisabled(),true,'an unlocked parent with a locked descendant cannot duplicate');
  assert.equal(await tab.locator('.inspector-actions .danger-action').isDisabled(),true,'an unlocked parent with a locked descendant cannot delete');
  assert.equal(await tab.locator('#copyNodes').isDisabled(),true,'clipboard affordance follows the same subtree lock');
  await lock(section.id).click();
  if(!(await lock(child.id).count()))await tab.getByRole('button',{name:'Mind kinyit'}).click();
  assert.equal(await lock(child.id).getAttribute('aria-pressed'),'true');
  assert.equal(await lock(child.id).isDisabled(),true,'explicit child lock remains set under a locked ancestor');
  assert.equal(posts.length,0,'lock/undo/redo only edit the local draft');
  if(!await tab.locator('#rightDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#openInspector').click();
  await tab.setViewportSize({width:320,height:720});
  await tab.waitForFunction(id=>{const el=document.querySelector(`.layer-lock-toggle[data-node-id="${CSS.escape(id)}"]`),bounds=el?.getBoundingClientRect();return bounds?.width>=44&&bounds?.height>=44},section.id);
  const nameBounds=await row(section.id).locator('strong').boundingBox();
  assert.ok(nameBounds.width>40,'the narrow mobile action layout preserves visible layer names');
  const widths=await lock(section.id).evaluate(el=>[el,...el.parentElement.querySelectorAll('button:not(.layer-row)')].map(button=>({w:button.getBoundingClientRect().width,h:button.getBoundingClientRect().height})));
  assert.ok(widths.every(({w,h})=>w>=44&&h>=44),'all direct actions retain touch-sized targets');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(draft.pages[pageId].nodes[section.id].locked,true);assert.equal(draft.pages[pageId].nodes[child.id].locked,true);assert.equal(published.pages[pageId].nodes[section.id].locked,false,'Save does not publish an authoring lock');
  await tab.reload();if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();await tab.locator('.rail-btn[data-tab="layers"]').click();
  assert.equal(await lock(section.id).getAttribute('aria-pressed'),'true');
  await lock(section.id).click();
  assert.equal(await lock(child.id).getAttribute('aria-pressed'),'true','unlocking the parent preserves the explicit child lock');
  assert.equal(await lock(child.id).isEnabled(),true);
  await lock(child.id).click();
  assert.equal(await lock(child.id).getAttribute('aria-pressed'),'false');
  assert.equal(posts.length,1,'unlocking after reload requires a new explicit Save');
  assert.deepEqual(errors,[]);
});

test('native HTML5 layer drag reorders the draft and only Publish changes the public tree',async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId],rootId=page.rootId;
  const first=createNode(NODE_TYPES.TEXT,{name:'Első réteg',parentId:rootId,props:{text:'Első tartalom'}});
  const second=createNode(NODE_TYPES.TEXT,{name:'Második réteg',parentId:rootId,props:{text:'Második tartalom'}});
  const locked=createNode(NODE_TYPES.TEXT,{name:'Zárolt réteg',parentId:rootId,props:{text:'Zárolt tartalom'}});locked.locked=true;
  page.nodes[rootId].children.push(first.id,second.id,locked.id);
  for(const node of [first,second,locked])page.nodes[node.id]=node;
  let draft=structuredClone(document),published=structuredClone(document),version=1;
  const posts=[],errors=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'native-layer-drag',title:'Native layer drag',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(request.document);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'native-layer-drag',title:'Native layer drag',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Native layer drag test'}});
    const asset=url.pathname==='/p/native-layer-drag'?'/visual-page.html':url.pathname;
    const file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(10000);tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const row=id=>tab.locator(`#layersTree .layer-row[data-node-id="${id}"]`);
  const orderedRows=async()=>await tab.locator('#layersTree .layer-row').evaluateAll(rows=>rows.map(item=>item.dataset.nodeId));
  assert.equal(await row(second.id).getAttribute('draggable'),'true');
  assert.equal(await row(locked.id).getAttribute('draggable'),'false','locked layers reject the native drag source');
  await row(second.id).scrollIntoViewIfNeeded();
  await row(first.id).scrollIntoViewIfNeeded();
  await tab.evaluate(()=>{window.__nativeDndEvents=[];for(const type of ['dragstart','dragover','drop'])document.addEventListener(type,event=>window.__nativeDndEvents.push({type,nodeId:event.target.closest?.('.layer-row')?.dataset.nodeId}),true)});
  await row(first.id).dragTo(row(second.id),{targetPosition:{x:15,y:40},steps:8});
  const afterDrag=await orderedRows();
  const nativeEvents=await tab.evaluate(()=>window.__nativeDndEvents.map(event=>event.type));
  assert.ok(afterDrag.indexOf(second.id)<afterDrag.indexOf(first.id),'native drag places the source before the target');
  assert.ok(nativeEvents.includes('dragstart')&&nativeEvents.includes('dragover')&&nativeEvents.includes('drop'),`the real HTML5 drag lifecycle completes: ${nativeEvents.join(', ')}`);
  assert.equal(posts.length,0,'native drag edits the local draft without saving');
  await tab.locator('#undo').click();
  assert.ok((await orderedRows()).indexOf(first.id)<(await orderedRows()).indexOf(second.id),'Undo restores the original order');
  await tab.locator('#redo').click();
  assert.ok((await orderedRows()).indexOf(second.id)<(await orderedRows()).indexOf(first.id),'Redo reapplies the native drop');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false,'Save updates the draft only');
  assert.deepEqual(published.pages[pageId].nodes[rootId].children,[first.id,second.id,locked.id],'the public order is unchanged after draft Save');
  await tab.reload();
  if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  assert.ok((await orderedRows()).indexOf(second.id)<(await orderedRows()).indexOf(first.id),'reload restores the saved draft order');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true,'Publish is a separate explicit write');
  assert.deepEqual(published.pages[pageId].nodes[rootId].children,[second.id,first.id,locked.id]);
  const publicTab=await browser.newPage({viewport:{width:1366,height:900}});publicTab.on('pageerror',error=>errors.push(error.message));
  await publicTab.goto(`http://127.0.0.1:${server.address().port}/p/native-layer-drag`);
  const publicOrder=await publicTab.locator('.visual-editor-node[data-node-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId));
  assert.ok(publicOrder.indexOf(second.id)<publicOrder.indexOf(first.id),'the published renderer exposes the reordered nodes in the new order');
  assert.deepEqual(errors,[]);
});

for(const width of [390,1366])test(`bulk layer rename previews atomically and saves separately from Publish at ${width}px`,async t=>{
  const document=createDocument(),pageId=document.activePageId,page=document.pages[pageId],rootId=page.rootId;
  const first=createNode(NODE_TYPES.TEXT,{name:'Hero [draft] one',parentId:rootId,props:{text:'First content'}});
  const second=createNode(NODE_TYPES.TEXT,{name:'Hero [draft] two',parentId:rootId,props:{text:'Second content'}});
  page.nodes[first.id]=first;page.nodes[second.id]=second;page.nodes[rootId].children.push(first.id,second.id);
  let draft=structuredClone(document),published=structuredClone(document),version=1;
  const posts=[],errors=[],publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'bulk-rename',title:'Bulk rename',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(request.document);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'bulk-rename',title:'Bulk rename',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Bulk rename test'}});
    const asset=url.pathname==='/p/bulk-rename'?'/visual-page.html':url.pathname,file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`,mobile=width<=850,editor=await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function');await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  const firstRow=editor.locator(`.layer-row[data-node-id="${first.id}"]`),secondRow=editor.locator(`.layer-row[data-node-id="${second.id}"]`),bulkButton=editor.locator('#bulkRenameSelection');
  assert.equal(await bulkButton.isDisabled(),true,'bulk rename requires multiple selected layers');
  await firstRow.click();await firstRow.focus();await editor.keyboard.press('Shift+ArrowDown');
  await editor.waitForFunction(id=>document.querySelector(`.layer-row[data-node-id="${CSS.escape(id)}"]`)?.getAttribute('aria-selected')==='true',second.id);
  assert.equal(await bulkButton.isEnabled(),true);
  await bulkButton.click();await editor.locator('#bulkRenameDialog').waitFor({state:'visible'});
  await editor.locator('#bulkRenameSearch').fill('[draft]');await editor.locator('#bulkRenameReplace').fill('$& <img src=x>');
  const preview=editor.locator('#bulkRenamePreview li');await editor.waitForFunction(()=>document.querySelectorAll('#bulkRenamePreview li').length===2);
  assert.match(await preview.first().textContent(),/Hero \$& <img src=x> one/,'replacement syntax is treated as literal text in the preview');
  assert.equal(await editor.locator('#bulkRenamePreview img').count(),0,'preview renders untrusted replacement text as text');
  assert.match(await editor.locator('#bulkRenameStatus').textContent(),/2 rétegnév változik/);
  await editor.locator('#applyBulkRename').click();
  assert.equal(posts.length,0,'bulk rename is a draft edit and does not save or publish');
  assert.equal(await firstRow.locator('strong').textContent(),'Hero $& <img src=x> one');
  assert.equal(await secondRow.locator('strong').textContent(),'Hero $& <img src=x> two');
  const undo=editor.locator(mobile?'#mobileUndo':'#undo'),redo=editor.locator(mobile?'#mobileRedo':'#redo');
  await undo.click();assert.equal(await firstRow.locator('strong').textContent(),'Hero [draft] one');
  await redo.click();assert.equal(await firstRow.locator('strong').textContent(),'Hero $& <img src=x> one');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false);
  assert.equal(draft.pages[pageId].nodes[first.id].name,'Hero $& <img src=x> one');
  assert.equal(published.pages[pageId].nodes[first.id].name,'Hero [draft] one','Save does not update published layer labels');
  await editor.reload();await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function');await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  assert.equal(await editor.locator(`.layer-row[data-node-id="${first.id}"] strong`).textContent(),'Hero $& <img src=x> one','reload restores the saved bulk rename');
  const publicBefore=await fetch(`${base}/api/public/pages?slug=bulk-rename`).then(response=>response.json());
  assert.equal(publicBefore.data.content.nodes[first.id].name,'Hero [draft] one','the public endpoint remains unchanged after Save');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true);
  const publicAfter=await fetch(`${base}/api/public/pages?slug=bulk-rename`).then(response=>response.json());
  assert.equal(publicAfter.data.content.nodes[first.id].name,'Hero $& <img src=x> one','only explicit Publish exposes the new layer metadata');
  assert.deepEqual(errors,[]);
});
