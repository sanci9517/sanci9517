import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261224-editor-group-drag-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261224-editor-group-drag-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261224-editor-group-drag-v1';

const publicRoot=resolve(import.meta.dirname,'../../public');

test('Canvas drag moves an unlocked multi-selection as one undoable draft batch',async t=>{
  const state=createEditorState(createDocument()),page=activePage(state),pageId=page.id,rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Első csoporttag'}});
  const firstId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:firstId,device:'desktop',patch:{x:'20px',y:'30px'}}});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Második csoporttag'}});
  const secondId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:secondId,device:'desktop',patch:{x:'140px',y:'70px'}}});
  const locked=createNode(NODE_TYPES.TEXT,{name:'Zárolt csoporttag',parentId:rootId,locked:true});
  page.nodes[locked.id]=locked;page.nodes[rootId].children.push(locked.id);
  execute(state,{type:'selection.set',payload:{ids:[firstId],primaryId:firstId}});

  let draft=structuredClone(state.document),published=structuredClone(draft),revision=1;
  const writes=[],errors=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'canvas-group-drag',title:'Csoportos vászonmozgatás',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'canvas-group-drag',title:'Csoportos vászonmozgatás',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/public/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'SANCI9517'}});
    const file=resolve(publicRoot,'.'+url.pathname);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:2560,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await editor.locator(`.node[data-node-id="${firstId}"]`).waitFor();
  await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function'&&document.querySelector('#saveStatus')?.textContent==='Mentve');
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Második csoporttag kijelölve, 2 elem a kijelölésben');
  await editor.locator('#canvas').evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})));
  await editor.waitForFunction(()=>document.querySelectorAll('#canvas .node.selected').length===0&&document.querySelectorAll('#layersTree .layer-row[aria-selected="true"]').length===0);
  assert.equal(writes.length,0,'blank Canvas click clears group selection without Save or Publish');
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Második csoporttag kijelölve, 2 elem a kijelölésben','the group can be freshly selected after clearing on the Canvas');
  const layerSearch=editor.locator('#leftPanelLayers .layers-tools > input');
  await layerSearch.focus();await editor.keyboard.press('Escape');
  assert.equal(await editor.locator('#canvas .node.selected').count(),2,'Escape inside the Layers search does not clear the Canvas selection');
  await editor.locator('#canvas').focus();
  await editor.keyboard.press('Escape');
  await editor.waitForFunction(()=>document.querySelectorAll('#canvas .node.selected').length===0&&document.querySelectorAll('#layersTree .layer-row[aria-selected="true"]').length===0);
  assert.equal(writes.length,0,'Escape clears the desktop group selection without Save or Publish');
  await editor.setViewportSize({width:390,height:844});
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});
  await editor.locator('#editorMenu').click();
  await editor.locator('#canvas').focus();
  await editor.keyboard.press('Escape');
  await editor.waitForFunction(()=>document.querySelectorAll('#canvas .node.selected').length===0&&document.querySelectorAll('#layersTree .layer-row[aria-selected="true"]').length===0);
  assert.equal(writes.length,0,'hardware Escape clears the selection in a mobile viewport without Save or Publish');
  assert.deepEqual(published.pages[pageId].nodes[firstId].responsive.desktop,{x:'20px',y:'30px'},'mobile selection clearing never changes the published Page Model');
  await editor.setViewportSize({width:320,height:700});
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});
  await editor.locator('#editorMenu').click();
  await editor.locator('#canvas').focus();
  await editor.keyboard.press('Escape');
  await editor.waitForFunction(()=>document.querySelectorAll('#canvas .node.selected').length===0&&document.querySelectorAll('#layersTree .layer-row[aria-selected="true"]').length===0);
  assert.equal(writes.length,0,'hardware Escape also clears the selection at the 320px narrow viewport without Save or Publish');
  await editor.setViewportSize({width:2560,height:900});
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});

  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).click({modifiers:['Control']});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Zárolt csoporttag kijelölve, 3 elem a kijelölésben');
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click({modifiers:['Shift']});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Első csoporttag kijelölve, 3 elem a kijelölésben');
  const blockedHandle=editor.locator(`.canvas-keyboard-move[data-node-id="${firstId}"]`);await blockedHandle.scrollIntoViewIfNeeded();const blockedBox=await blockedHandle.boundingBox();
  const blockedStart={x:blockedBox.x+blockedBox.width/2,y:blockedBox.y+blockedBox.height/2};
  await editor.mouse.move(blockedStart.x,blockedStart.y);
  await editor.mouse.down();await editor.mouse.move(blockedStart.x+35,blockedStart.y+25,{steps:3});await editor.waitForTimeout(600);await editor.mouse.up();
  await editor.waitForTimeout(20);
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Első csoporttag kijelölve, 3 elem a kijelölésben','a rejected gesture keeps the complete selection intact');
  assert.deepEqual(await editor.locator(`.node[data-node-id="${firstId}"]`).evaluate(el=>({x:el.style.left,y:el.style.top})),{x:'20px',y:'30px'});
  assert.deepEqual(await editor.locator(`.node[data-node-id="${secondId}"]`).evaluate(el=>({x:el.style.left,y:el.style.top})),{x:'140px',y:'70px'});
  assert.equal(writes.length,0,'rejecting a locked group never writes or partially previews geometry');
  const blank=await editor.locator('#canvas').evaluate(canvas=>{const box=canvas.getBoundingClientRect();for(let x=box.left+15;x<box.right-15;x+=25)for(let y=box.top+15;y<box.bottom-15;y+=25){const el=document.elementFromPoint(x,y);if(el&&canvas.contains(el)&&!el.closest('.node,button,input,textarea,select,a'))return {x,y}}return null});
  assert.ok(blank,'a real blank Canvas point is available for a new intentional gesture');
  await editor.mouse.click(blank.x,blank.y);await editor.waitForFunction(()=>document.querySelectorAll('#canvas .node.selected').length===0);
  assert.equal(writes.length,0,'a new intentional blank click after rejection still clears selection without persistence');
  await editor.locator(`.layer-row[data-node-id="${firstId}"]`).click();
  await editor.locator(`.layer-row[data-node-id="${secondId}"]`).click({modifiers:['Control']});

  const geometry=id=>editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>({x:el.style.left,y:el.style.top}));
  assert.deepEqual(await geometry(firstId),{x:'20px',y:'30px'});
  assert.deepEqual(await geometry(secondId),{x:'140px',y:'70px'});
  const groupBeforeCancel=[await geometry(firstId),await geometry(secondId)];
  const escapePreview=await editor.locator('.node[data-node-id="'+secondId+'"]').evaluate(el=>{
    const rect=el.getBoundingClientRect(),pointerId=992,base={bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2};
    el.dispatchEvent(new PointerEvent('pointerdown',base));
    el.dispatchEvent(new PointerEvent('pointermove',{...base,clientX:base.clientX+52,clientY:base.clientY+28}));
    return {x:el.style.left,y:el.style.top};
  });
  assert.notDeepEqual(escapePreview,groupBeforeCancel[1],'Escape scenario starts with a transient multi-selection preview');
  await editor.keyboard.press('Escape');
  await editor.waitForFunction(ids=>ids.every((id,index)=>{
    const element=document.querySelector('.node[data-node-id="'+CSS.escape(id)+'"]'),expected=index===0?{x:'20px',y:'30px'}:{x:'140px',y:'70px'};
    return element?.style.left===expected.x&&element?.style.top===expected.y;
  }),[firstId,secondId]);
  assert.equal(await editor.locator('#canvas .node.selected').count(),2,'Escape cancels an active drag without clearing group selection');
  assert.equal(writes.length,0,'Escape cancellation never persists a transient group position');
  const cancelledPreview=await editor.locator(`.node[data-node-id="${secondId}"]`).evaluate(el=>{
    const rect=el.getBoundingClientRect(),pointerId=991,base={bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2};
    el.dispatchEvent(new PointerEvent('pointerdown',base));
    el.dispatchEvent(new PointerEvent('pointermove',{...base,clientX:base.clientX+64,clientY:base.clientY+40}));
    return {x:el.style.left,y:el.style.top};
  });
  assert.notDeepEqual(cancelledPreview,groupBeforeCancel[1],'group pointer movement first creates a transient preview');
  await editor.locator(`.node[data-node-id="${secondId}"]`).evaluate(el=>{
    const rect=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:991,pointerType:'mouse',button:0,clientX:rect.left,clientY:rect.top}));
  });
  await editor.waitForFunction(ids=>ids.every((id,index)=>{
    const element=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`),expected=index===0?{x:'20px',y:'30px'}:{x:'140px',y:'70px'};
    return element?.style.left===expected.x&&element?.style.top===expected.y;
  }),[firstId,secondId]);
  assert.deepEqual([await geometry(firstId),await geometry(secondId)],groupBeforeCancel,'pointercancel restores every selected root atomically');
  assert.equal(writes.length,0,'pointercancel never writes the group preview');
  const beforeLostCapture=[await geometry(firstId),await geometry(secondId)];
  const captureNode=editor.locator(`.node[data-node-id="${secondId}"]`),captureBox=await captureNode.boundingBox();
  await captureNode.evaluate(el=>el.addEventListener('pointerdown',event=>{window.__canvasLostCapturePointerId=event.pointerId},{once:true}));
  await editor.mouse.move(captureBox.x+captureBox.width/2,captureBox.y+captureBox.height/2);
  await editor.mouse.down();await editor.mouse.move(captureBox.x+captureBox.width/2+48,captureBox.y+captureBox.height/2+32,{steps:4});
  assert.notDeepEqual(await geometry(secondId),beforeLostCapture[1],'native pointer drag creates a preview before capture is lost');
  const lostCapturePointerId=await editor.evaluate(()=>window.__canvasLostCapturePointerId);
  assert.equal(await captureNode.evaluate((el,id)=>el.hasPointerCapture(id),lostCapturePointerId),true,'the Canvas node owns native pointer capture during the drag');
  await captureNode.evaluate((el,id)=>el.dispatchEvent(new PointerEvent('lostpointercapture',{bubbles:true,pointerId:id,pointerType:'mouse'})),lostCapturePointerId);
  await editor.waitForFunction(ids=>ids.every((id,index)=>{
    const element=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`),expected=index===0?{x:'20px',y:'30px'}:{x:'140px',y:'70px'};
    return element?.style.left===expected.x&&element?.style.top===expected.y;
  }),[firstId,secondId]);
  await editor.mouse.up();
  assert.deepEqual([await geometry(firstId),await geometry(secondId)],beforeLostCapture,'lostpointercapture restores the complete group geometry');
  assert.equal(await editor.locator('#canvas .node.selected').count(),2,'lostpointercapture preserves group selection');
  assert.equal(writes.length,0,'lostpointercapture never writes the group preview');
  await editor.locator('#zoomIn').click();await editor.locator('#zoomIn').click();
  const moveHandle=editor.locator(`.canvas-keyboard-move[data-node-id="${secondId}"]`);await moveHandle.scrollIntoViewIfNeeded();const box=await moveHandle.boundingBox();
  const start={x:box.x+box.width/2,y:box.y+box.height/2};
  await editor.mouse.move(start.x,start.y);
  await editor.mouse.down();await editor.mouse.move(start.x+48,start.y+32,{steps:5});await editor.mouse.up();
  const afterFirst=await geometry(firstId),afterSecond=await geometry(secondId);
  assert.ok(Number.parseFloat(afterFirst.x)>20&&Number.parseFloat(afterSecond.x)>140,`the whole selection moved to the right (${JSON.stringify({afterFirst,afterSecond,box})})`);
  assert.ok(Number.parseFloat(afterFirst.y)>30&&Number.parseFloat(afterSecond.y)>70,'the whole selection moved down');
  assert.ok(Math.abs((Number.parseFloat(afterFirst.x)-20)-(Number.parseFloat(afterSecond.x)-140))<0.02,'both selected nodes receive the same horizontal movement at a non-default zoom');
  assert.ok(Math.abs((Number.parseFloat(afterFirst.y)-30)-(Number.parseFloat(afterSecond.y)-70))<0.02,'both selected nodes receive the same vertical movement at a non-default zoom');
  assert.equal(writes.length,0,'pointer movement remains local to the unsaved Page Model');
  assert.deepEqual(published.pages[pageId].nodes[firstId].responsive.desktop,{x:'20px',y:'30px'});
  assert.deepEqual(published.pages[pageId].nodes[secondId].responsive.desktop,{x:'140px',y:'70px'});

  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(ids=>document.querySelector(`.node[data-node-id="${CSS.escape(ids[0])}"]`)?.style.left==='20px'&&document.querySelector(`.node[data-node-id="${CSS.escape(ids[1])}"]`)?.style.left==='140px',[firstId,secondId]);
  await editor.keyboard.press('Control+Shift+z');
  await editor.waitForFunction(ids=>document.querySelector(`.node[data-node-id="${CSS.escape(ids[0])}"]`)?.style.left!=='20px'&&document.querySelector(`.node[data-node-id="${CSS.escape(ids[1])}"]`)?.style.left!=='140px',[firstId,secondId]);
  const beforeKeyboard=[await geometry(firstId),await geometry(secondId)];
  await editor.locator(`.canvas-keyboard-move[data-node-id="${secondId}"]`).press('ArrowRight');
  const afterKeyboard=[await geometry(firstId),await geometry(secondId)];
  for(let index=0;index<2;index++){
    assert.ok(Math.abs((Number.parseFloat(afterKeyboard[index].x)-Number.parseFloat(beforeKeyboard[index].x))-1)<.02,'one keyboard move advances every selected root by one pixel');
    assert.equal(afterKeyboard[index].y,beforeKeyboard[index].y,'horizontal group movement leaves vertical position intact');
  }
  assert.ok(Math.abs((Number.parseFloat(afterKeyboard[0].x)-Number.parseFloat(beforeKeyboard[0].x))-(Number.parseFloat(afterKeyboard[1].x)-Number.parseFloat(beforeKeyboard[1].x)))<.02,'keyboard movement preserves the spacing between selected roots');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(({ids,expected})=>ids.every((id,index)=>{const element=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return element?.style.left===expected[index].x&&element?.style.top===expected[index].y}),{ids:[firstId,secondId],expected:beforeKeyboard});
  await editor.keyboard.press('Control+Shift+z');
  await editor.waitForFunction(({ids,expected})=>ids.every((id,index)=>{const element=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return element?.style.left===expected[index].x&&element?.style.top===expected[index].y}),{ids:[firstId,secondId],expected:afterKeyboard});
  assert.equal(writes.length,0,'keyboard move and both batch Undo/Redo steps never save or publish');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false,'Save remains a draft-only request');
  assert.notDeepEqual(draft.pages[pageId].nodes[firstId].responsive.desktop,published.pages[pageId].nodes[firstId].responsive.desktop);
  assert.notDeepEqual(draft.pages[pageId].nodes[secondId].responsive.desktop,published.pages[pageId].nodes[secondId].responsive.desktop);
  await editor.reload();
  await editor.locator(`.node[data-node-id="${firstId}"]`).waitFor();
  assert.deepEqual(await geometry(firstId),afterKeyboard[0],'draft reload restores the complete first root position');
  assert.deepEqual(await geometry(secondId),afterKeyboard[1],'draft reload restores the complete second root position');
  const publicBeforePublish=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual(publicBeforePublish.data.content.nodes[firstId].responsive.desktop,{x:'20px',y:'30px'},'draft reload still leaves the first published root unchanged');
  assert.deepEqual(publicBeforePublish.data.content.nodes[secondId].responsive.desktop,{x:'140px',y:'70px'},'draft reload still leaves the second published root unchanged');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true,'group Publish is a second, explicit request');
  assert.deepEqual(published.pages[pageId].nodes[firstId].responsive.desktop,{x:afterKeyboard[0].x,y:afterKeyboard[0].y});
  assert.deepEqual(published.pages[pageId].nodes[secondId].responsive.desktop,{x:afterKeyboard[1].x,y:afterKeyboard[1].y});
  const publicAfterPublish=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual(publicAfterPublish.data.content.nodes[firstId].responsive.desktop,{x:afterKeyboard[0].x,y:afterKeyboard[0].y});
  assert.deepEqual(publicAfterPublish.data.content.nodes[secondId].responsive.desktop,{x:afterKeyboard[1].x,y:afterKeyboard[1].y});
  assert.deepEqual(errors,[]);
});

test('Canvas drag normalizes a selected ancestor and descendant to one movable root',async t=>{
  const state=createEditorState(createDocument()),page=activePage(state),pageId=page.id,rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId,name:'Kijelölt szülő'}});
  const parentId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:parentId,device:'desktop',patch:{x:'24px',y:'28px'}}});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId,name:'Kijelölt gyermek'}});
  const childId=state.selection.primaryId;
  execute(state,{type:'responsive.set',payload:{nodeId:childId,device:'desktop',patch:{x:'12px',y:'16px'}}});
  execute(state,{type:'selection.set',payload:{ids:[parentId,childId],primaryId:childId}});
  const draft=structuredClone(state.document),writes=[],errors=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'nested-group',title:'Nested group',content:draft,revision:1,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-1',version:1}]}});
      writes.push(req.method);return json({ok:false,error:{code:'UNEXPECTED_WRITE',message:'The drag must stay local.'}});
    }
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],siteName:'SANCI9517'}});
    const file=resolve(publicRoot,'.'+url.pathname);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:2560,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
  await editor.locator('.node[data-node-id="'+parentId+'"]').waitFor();
  await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function'&&document.querySelector('#saveStatus')?.textContent==='Mentve');
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator('.layer-row[data-node-id="'+parentId+'"]').click();
  await editor.locator('.layer-row[data-node-id="'+childId+'"]').click({modifiers:['Control']});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Kijelölt gyermek kijelölve, 2 elem a kijelölésben');
  const parent=editor.locator('.node[data-node-id="'+parentId+'"]'),child=editor.locator('.node[data-node-id="'+childId+'"]');
  const beforeParent=await parent.boundingBox(),beforeChild=await child.boundingBox(),childBox=await child.boundingBox();
  await editor.mouse.move(childBox.x+childBox.width/2,childBox.y+childBox.height/2);
  await editor.mouse.down();await editor.mouse.move(childBox.x+childBox.width/2+48,childBox.y+childBox.height/2+32,{steps:5});await editor.mouse.up();
  const afterParent=await parent.boundingBox(),afterChild=await child.boundingBox(),deltaX=afterParent.x-beforeParent.x,deltaY=afterParent.y-beforeParent.y;
  assert.ok(deltaX>0&&deltaY>0,'dragging the selected child moves the canonical selected ancestor root');
  assert.ok(Math.abs((afterChild.x-beforeChild.x)-deltaX)<.02&&Math.abs((afterChild.y-beforeChild.y)-deltaY)<.02,'the descendant follows its moved ancestor exactly once');
  assert.equal(writes.length,0,'nested group preview is local and never writes the Page Model directly');
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Kijelölt gyermek kijelölve, 2 elem a kijelölésben','the parent/child multi-selection stays synchronized after movement');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(({parentId,childId,px,py,cx,cy})=>{
    const p=document.querySelector('.node[data-node-id="'+CSS.escape(parentId)+'"]'),c=document.querySelector('.node[data-node-id="'+CSS.escape(childId)+'"]');
    return Math.abs(p.getBoundingClientRect().x-px)<.02&&Math.abs(p.getBoundingClientRect().y-py)<.02&&Math.abs(c.getBoundingClientRect().x-cx)<.02&&Math.abs(c.getBoundingClientRect().y-cy)<.02;
  },{parentId,childId,px:beforeParent.x,py:beforeParent.y,cx:beforeChild.x,cy:beforeChild.y});
  assert.equal(writes.length,0,'Undo restores the canonical ancestor without persistence');
  assert.deepEqual(errors,[]);
});
