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

test('editor selection breadcrumb follows the hierarchy, selects ancestors with keyboard and touch, and stays out of document history',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId,rootId=activePage(model).rootId;
  const add=(parentId,type,name)=>{
    execute(model,{type:'element.add',payload:{type,parentId,name,props:type==='text'?{text:name}:{}}});return model.selection.primaryId;
  };
  const sectionName='Bemutatkozás – hosszabb szakasz megnevezése';
  const containerName='Szöveges tartalmak – hosszabb konténer megnevezése';
  const sectionId=add(rootId,'section',sectionName),containerId=add(sectionId,'container',containerName);
  const firstId=add(containerId,'text','Első szöveg'),secondId=add(containerId,'text','Második szöveg');
  const initial=structuredClone(model.document),posts=[];
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:initial,revision:1,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:initial,publishedRevisionId:'published'},revisions:[{id:'revision-1',version:1}]}});
      let body='';for await(const chunk of req)body+=chunk;posts.push(JSON.parse(body));
      return json({ok:true,data:{pageId,version:2,revisionId:'revision-2'}});
    }
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(publicDir,'.'+url.pathname);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  t.after(()=>new Promise(done=>server.close(done)));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(()=>browser.close());
  const editor=await browser.newPage({viewport:{width:1366,height:900},hasTouch:true}),errors=[];
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  const canvasNode=id=>editor.locator(`.node[data-node-id="${id}"]`);
  const layerRow=id=>editor.locator(`#layersTree .layer-row[data-node-id="${id}"]`);
  const trail=editor.getByRole('navigation',{name:'Kijelölési útvonal',exact:true});
  const path=()=>trail.locator('[data-breadcrumb-node-id]').evaluateAll(items=>items.map(item=>item.dataset.breadcrumbNodeId));
  const current=()=>trail.locator('[aria-current="location"]').getAttribute('data-breadcrumb-node-id');
  const select=async(id,{ctrlKey=false}={})=>{await canvasNode(id).dispatchEvent('click',{bubbles:true,ctrlKey})};
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await canvasNode(firstId).waitFor({state:'attached'});
  await select(firstId);
  assert.deepEqual(await path(),[rootId,sectionId,containerId,firstId]);
  assert.equal(await current(),firstId);
  assert.equal(await trail.getByRole('listitem').count(),4);
  assert.equal(await trail.locator('[aria-current]').count(),1);
  assert.equal(await trail.getByRole('button').count(),3,'only ancestors are actionable');
  assert.equal(await trail.locator('.selection-breadcrumb-separator[aria-hidden="true"]').count(),3);
  // The keyboard selection must be routed through the real editor, not just
  // update a separate breadcrumb widget or persist an authored element.
  const ancestor=trail.getByRole('button',{name:containerName+' kijelölése',exact:true});
  await ancestor.focus();await ancestor.press('Enter');
  assert.deepEqual(await path(),[rootId,sectionId,containerId]);
  assert.equal(await current(),containerId);
  assert.equal(await editor.evaluate(()=>document.activeElement?.dataset?.breadcrumbNodeId),containerId,'focus remains in the navigation after the ancestor becomes current');
  assert.equal(await canvasNode(containerId).evaluate(el=>el.classList.contains('selected')),true);
  assert.equal(await canvasNode(firstId).evaluate(el=>el.classList.contains('selected')),false);
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  assert.equal(await editor.locator('.inspector-selection > b').textContent(),containerName);
  await editor.locator('.rail-btn[data-tab="layers"]').click();
  assert.equal(await layerRow(containerId).evaluate(el=>el.classList.contains('active')),true);
  await select(firstId);await select(secondId,{ctrlKey:true});
  assert.deepEqual(await path(),[rootId,sectionId,containerId,secondId]);
  assert.equal(await current(),secondId);
  assert.match(await trail.getByRole('status').textContent(),/2 elem kijelölve.*Elsődleges útvonal/);
  await trail.getByRole('button',{name:sectionName+' kijelölése',exact:true}).click();
  assert.deepEqual(await path(),[rootId,sectionId]);
  assert.equal(await trail.getByRole('status').count(),0,'ancestor selection clears multi-selection');
  await select(secondId);
  await select(firstId,{ctrlKey:true});
  assert.equal(await layerRow(firstId).getAttribute('aria-selected'),'true','each selected Canvas node is exposed as selected in Layers');
  assert.equal(await layerRow(secondId).getAttribute('aria-selected'),'true','multi-selection keeps every selected layer exposed');
  assert.equal(await layerRow(firstId).evaluate(el=>el.classList.contains('active')),true,'the primary Canvas selection is the active layer row');
  assert.equal(await layerRow(secondId).evaluate(el=>el.classList.contains('active')),false,'secondary selected layers are not confused with the primary row');
  assert.equal(await editor.locator('.multi-inspector h3').textContent(),'2 elem közös beállításai','the Inspector follows the same two-node selection');
  await select(secondId);
  const recent=editor.locator('#recentLayerSelection');
  await recent.locator('summary').click();
  const recentFirst=recent.locator('[data-recent-layer-id="'+firstId+'"]');
  await recentFirst.click();
  assert.equal(await current(),firstId);
  assert.equal(await layerRow(firstId).getAttribute('aria-selected'),'true');
  await recent.locator('.recent-layer-clear').click();
  assert.equal(await recent.locator('[data-recent-layer-id]').count(),0);
  await select(secondId);
  assert.equal(await recent.locator('[data-recent-layer-id="'+secondId+'"]').count(),1);
  assert.equal(posts.length,0);
  await editor.setViewportSize({width:390,height:844});
  for(const [side,dock] of [['right','#rightDock'],['left','#leftDock']]){
    if(!await editor.locator(dock).evaluate(el=>el.classList.contains('closed')))await editor.locator(`${dock} [data-collapse="${side}"]:visible`).click();
  }
  await trail.waitFor({state:'visible'});
  assert.equal(await current(),secondId);
  const mobileSize=await trail.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,buttons:[...el.querySelectorAll('button')].map(button=>({width:button.getBoundingClientRect().width,height:button.getBoundingClientRect().height})),pageWidth:document.documentElement.scrollWidth,viewportWidth:document.documentElement.clientWidth}));
  assert.ok(mobileSize.scrollWidth>mobileSize.width,'long hierarchy scrolls within its own strip');
  assert.ok(mobileSize.buttons.every(button=>button.width>=44&&button.height>=44),'mobile ancestor controls have 44px touch targets');
  assert.ok(mobileSize.pageWidth<=mobileSize.viewportWidth+1,'long selection path cannot widen the editor shell');
  await trail.getByRole('button',{name:'Oldal gyökér kijelölése',exact:true}).tap();
  assert.deepEqual(await path(),[rootId]);
  assert.equal(await current(),rootId);
  assert.equal(await canvasNode(rootId).evaluate(el=>el.classList.contains('selected')),true);
  await editor.locator('#editorMenu').tap();
  if(await editor.locator('#leftTabLayers').getAttribute('aria-selected')!=='true')await editor.locator('#leftTabLayers').tap();
  const mobileRecent=editor.locator('#recentLayerSelection');
  if(!await mobileRecent.evaluate(el=>el.open))await mobileRecent.locator('summary').tap();
  const mobileChoice=mobileRecent.locator('[data-recent-layer-id="'+secondId+'"]');
  await mobileChoice.waitFor();
  const recentBox=await mobileChoice.boundingBox();
  assert.ok(recentBox.height>=44&&recentBox.x>=0&&recentBox.x+recentBox.width<=391,'recent layer choice is touch-sized and fits mobile dock');
  await mobileChoice.tap();
  assert.equal(await current(),secondId);

  assert.equal(await editor.locator('#saveStatus').textContent(),'Mentve','selection-only actions do not mark the document dirty');
  assert.equal(posts.length,0,'selection never saves or publishes');
  assert.deepEqual(errors,[]);
});
