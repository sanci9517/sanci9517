import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js';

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
