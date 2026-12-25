import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const publicRoot=resolve(import.meta.dirname,'../../public');

for(const width of [320,390,1366])test(`selected Canvas element can be moved and undone with the keyboard at ${width}px without implicit publishing`,async t=>{
  const state=createEditorState(createDocument()),page=activePage(state),pageId=page.id,rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});
  const movableId=state.selection.primaryId,movable=page.nodes[movableId];
  execute(state,{type:'element.update',payload:{nodeId:movableId,patch:{name:'Mozgatható cím'}}});
  const activeDevice=width<=850?'mobile':'desktop';
  const otherDevice=activeDevice==='desktop'?'mobile':'desktop';
  execute(state,{type:'responsive.set',payload:{nodeId:movableId,device:activeDevice,patch:{x:'12px',y:'24px'}}});
  execute(state,{type:'responsive.set',payload:{nodeId:movableId,device:otherDevice,patch:{x:'72px',y:'84px'}}});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId,name:'Backspace cél'}});
  const backspaceId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId,name:'Delete cél'}});
  const deleteId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:deleteId,name:'Törlendő gyermek'}});
  const deleteChildId=state.selection.primaryId;
  const locked=createNode(NODE_TYPES.TEXT,{name:'Zárolt cím',parentId:rootId,locked:true});
  page.nodes[locked.id]=locked;page.nodes[rootId].children.push(locked.id);
  execute(state,{type:'selection.set',payload:{ids:[movableId],primaryId:movableId}});

  let draft=structuredClone(state.document),published=structuredClone(draft),revision=1;
  draft.pages[pageId].nodes[locked.id].interactions={malformed:true};
  const writes=[],errors=[],htmlRoot=publicRoot;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'keyboard-move',title:'Billentyűzetes mozgatás',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'keyboard-move',title:'Billentyűzetes mozgatás',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/public/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'SANCI9517'}});
    const asset=url.pathname==='/p/keyboard-move'?'/visual-page.html':url.pathname,file=resolve(htmlRoot,'.'+asset);
    if(!file.startsWith(htmlRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await editor.locator(`.node[data-node-id="${movableId}"]`).waitFor();
  await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function'&&document.querySelector('#saveStatus')?.textContent==='Mentve');
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  const malformedTarget=editor.locator(`.layer-row[data-node-id="${backspaceId}"]`);
  await malformedTarget.click();await malformedTarget.focus();
  let unexpectedDeleteDialog=false;
  const captureUnexpectedDeleteDialog=dialog=>{unexpectedDeleteDialog=true;void dialog.dismiss()};
  editor.on('dialog',captureUnexpectedDeleteDialog);
  await editor.keyboard.press('Backspace');
  await editor.waitForTimeout(100);
  assert.equal(await editor.locator('#saveStatus').textContent(),'Egy réteg oldalinterakciói nem vizsgálhatók teljesen.');
  editor.off('dialog',captureUnexpectedDeleteDialog);
  assert.equal(unexpectedDeleteDialog,false,'an incomplete Page Action inventory never opens a destructive confirmation');
  assert.equal(await malformedTarget.count(),1,'a malformed unrelated source keeps the target layer intact');
  assert.equal(writes.length,0,'rejecting an incomplete dependency preview cannot save or publish');
  delete draft.pages[pageId].nodes[locked.id].interactions;revision++;
  await editor.reload();
  await editor.locator(`.node[data-node-id="${movableId}"]`).waitFor();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  if(width<=850){await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await editor.locator(`.node[data-node-id="${movableId}"][data-device="mobile"]`).waitFor();}
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).click();
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Mozgatható cím kijelölve','the polite live region announces the accessible node name instead of an opaque ID');
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).focus();
  await editor.keyboard.press('Shift+ArrowDown');
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Backspace cél kijelölve, 2 elem a kijelölésben','the live region announces the primary layer and count after keyboard range selection');
  await editor.locator(`.layer-row[data-node-id="${backspaceId}"]`).focus();
  await editor.keyboard.press('Control+Space');
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Mozgatható cím kijelölve','the live region updates when keyboard multi-select removes the primary layer');
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).focus();
  await editor.keyboard.press('Control+Space');
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Nincs kijelölt elem','the live region announces an empty keyboard selection');
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).click();
  const move=editor.locator(`.canvas-keyboard-move[data-node-id="${movableId}"]`);
  await move.waitFor({state:'visible'});
  assert.equal(await move.getAttribute('aria-label'),'Mozgatható cím elem mozgatása');
  assert.match(await move.getAttribute('aria-keyshortcuts'),/ArrowLeft.*Shift\+ArrowDown/);
  assert.match(await move.getAttribute('aria-description'),/1 képpont.*10 képpont/);
  assert.match(await move.getAttribute('aria-description'),/Egérrel vagy érintéssel húzd/u,'the move control explains both pointer and touch dragging');
  assert.equal(await editor.locator(`.canvas-keyboard-move[data-node-id="${rootId}"]`).count(),0,'the page root cannot be moved as a content element');

  const geometry=async()=>editor.locator(`.node[data-node-id="${movableId}"]`).evaluate(el=>({x:el.style.left,y:el.style.top}));
  const roundedGeometry=async()=>Object.fromEntries(Object.entries(await geometry()).map(([axis,value])=>[axis,Number.parseFloat(value).toFixed(2)]));
  let expectedGeometry={x:'13px',y:'34px'};
  assert.deepEqual(await geometry(),{x:'12px',y:'24px'});
  if(width<=850){await editor.locator('#editorMenu').click();await editor.waitForFunction(()=>document.querySelector('.canvas-area')?.inert===false)}
  await move.press('ArrowRight');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px',movableId);
  assert.equal(await editor.evaluate(()=>document.activeElement?.classList.contains('canvas-keyboard-move')),true,'a rerender keeps focus on the move control');
  await editor.keyboard.press('Shift+ArrowDown');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
  assert.deepEqual(await geometry(),{x:'13px',y:'34px'},'Shift+arrow uses a 10 CSS-pixel step at every canvas zoom');
  assert.equal(writes.length,0,'movement changes the local Page Model and does not autosave or publish');

  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='12px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='24px',movableId);
  assert.equal(writes.length,0,'Undo remains local');
  await editor.keyboard.press('Control+Shift+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
  assert.equal(writes.length,0,'Redo remains local');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='12px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='24px',movableId);
  await editor.keyboard.press('Control+y');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
  await editor.keyboard.press('Meta+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='12px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='24px',movableId);
  await editor.keyboard.press('Meta+y');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
  if(width>850){
    await editor.locator('#undo').click();
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='12px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='24px',movableId);
    await editor.locator('#redo').click();
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
  }
  assert.equal(writes.length,0,'Ctrl+Y, Meta+Y, and the visible desktop toolbar Undo/Redo stay in the local draft');

  // The accessible move handle applies one atomic responsive command to the
  // whole keyboard-selected root set, preserving each item's relative offset.
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  const multiMovableRow=editor.locator(`.layer-row[data-node-id="${movableId}"]`),multiBackspaceRow=editor.locator(`.layer-row[data-node-id="${backspaceId}"]`);
  await multiMovableRow.focus();await editor.keyboard.press('Shift+ArrowDown');
  await editor.waitForFunction(({first,second})=>document.querySelector(`.layer-row[data-node-id="${CSS.escape(first)}"]`)?.getAttribute('aria-selected')==='true'&&document.querySelector(`.layer-row[data-node-id="${CSS.escape(second)}"]`)?.getAttribute('aria-selected')==='true',{first:movableId,second:backspaceId});
  assert.equal(await editor.locator('#canvasSelectionAnnouncement').textContent(),'Backspace cél kijelölve, 2 elem a kijelölésben','the accessible Layer tree announces the multi-selection and its primary item');
  if(width<=850){await editor.locator('#editorMenu').click();await editor.waitForFunction(()=>document.querySelector('.canvas-area')?.inert===false)}
  const groupMove=editor.locator(`.canvas-keyboard-move[data-node-id="${backspaceId}"]`);
  await groupMove.waitFor({state:'visible'});
  const groupGeometry=async()=>Promise.all([movableId,backspaceId].map(id=>editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>({x:Number.parseFloat(getComputedStyle(el).left),y:Number.parseFloat(getComputedStyle(el).top)}))));
  const beforeGroup=await groupGeometry();
  await groupMove.focus();await editor.keyboard.press('ArrowRight');
  await editor.waitForFunction(({ids,before})=>ids.every((id,index)=>{const node=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return Number.parseFloat(getComputedStyle(node).left)===before[index].x+1&&Number.parseFloat(getComputedStyle(node).top)===before[index].y}),{ids:[movableId,backspaceId],before:beforeGroup});
  const afterGroup=await groupGeometry();
  assert.deepEqual(afterGroup,beforeGroup.map(item=>({x:item.x+1,y:item.y})),'one keyboard step moves every selected root by the same CSS-pixel delta');
  assert.equal(await editor.evaluate(()=>document.activeElement?.classList.contains('canvas-keyboard-move')),true,'atomic multi-move keeps focus on its accessible handle');
  assert.equal(writes.length,0,'keyboard multi-move stays a local draft');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(({ids,before})=>ids.every((id,index)=>{const node=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return Number.parseFloat(getComputedStyle(node).left)===before[index].x&&Number.parseFloat(getComputedStyle(node).top)===before[index].y}),{ids:[movableId,backspaceId],before:beforeGroup});
  assert.deepEqual(await groupGeometry(),beforeGroup,'one Undo restores both selected items atomically');
  await editor.keyboard.press('Control+Shift+z');
  await editor.waitForFunction(({ids,after})=>ids.every((id,index)=>{const node=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return Number.parseFloat(getComputedStyle(node).left)===after[index].x&&Number.parseFloat(getComputedStyle(node).top)===after[index].y}),{ids:[movableId,backspaceId],after:afterGroup});
  assert.deepEqual(await groupGeometry(),afterGroup,'one Redo restores the exact atomic multi-move');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(({ids,before})=>ids.every((id,index)=>{const node=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return Number.parseFloat(getComputedStyle(node).left)===before[index].x&&Number.parseFloat(getComputedStyle(node).top)===before[index].y}),{ids:[movableId,backspaceId],before:beforeGroup});
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await multiMovableRow.click();
  if(width<=850){await editor.locator('#editorMenu').click();await editor.waitForFunction(()=>document.querySelector('.canvas-area')?.inert===false)}
  await move.waitFor({state:'visible'});
  assert.equal(await editor.locator('.layer-row[aria-selected="true"]').count(),1,'the later single-node resize/drag checks start from an explicit single selection');
  assert.equal(writes.length,0,'keyboard multi-move, Undo and Redo never Save or Publish');

  if(width>850){
    for(let step=0;step<5;step++)await editor.locator('#zoomOut').click();
    await editor.waitForFunction(()=>document.querySelector('#zoom')?.textContent==='50%');
    const handle=editor.locator(`.canvas-keyboard-move[data-node-id="${movableId}"]`),handleBox=await handle.boundingBox();
    assert.ok(handleBox,'the selected node exposes its direct move handle at 50% zoom');
    await handle.focus();await editor.keyboard.press('ArrowRight');
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='14px',movableId);
    await editor.keyboard.press('Shift+ArrowDown');
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='44px',movableId);
    assert.deepEqual(await geometry(),{x:'14px',y:'44px'},'keyboard movement remains one and ten CSS pixels at 50% canvas zoom');
    assert.equal(await editor.evaluate(()=>document.activeElement?.classList.contains('canvas-keyboard-move')),true,'keyboard movement keeps focus on the accessible move handle at low zoom');
    assert.equal(writes.length,0,'low-zoom keyboard edits stay in the local draft');
    await editor.locator('#undo').click();
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
    await editor.locator('#redo').click();
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='14px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='44px',movableId);
    assert.equal(writes.length,0,'low-zoom keyboard Undo/Redo never saves or publishes');
    await editor.locator('#undo').click();
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
    const beforePointer=await geometry(),start={x:handleBox.x+handleBox.width/2,y:handleBox.y+handleBox.height/2};
    await editor.mouse.move(start.x,start.y);await editor.mouse.down();
    await editor.mouse.move(start.x+20,start.y+14,{steps:6});await editor.mouse.up();
    await editor.waitForTimeout(100);
    const livePointer=await geometry();
    assert.notDeepEqual(livePointer,beforePointer,'mouse dragging the explicit move handle updates geometry at 50% zoom');
    const afterPointer=livePointer,deltaX=Number.parseFloat(afterPointer.x)-Number.parseFloat(beforePointer.x),deltaY=Number.parseFloat(afterPointer.y)-Number.parseFloat(beforePointer.y);
    assert.ok(Math.abs(deltaX-40)<=6&&Math.abs(deltaY-28)<=6,`real mouse movement is converted from screen pixels to CSS pixels at 50% zoom (with the documented 6 CSS-pixel alignment threshold): ${JSON.stringify({beforePointer,afterPointer,deltaX,deltaY})}`);
    assert.equal(writes.length,0,'50% pointer movement stays in the local draft');
    await editor.keyboard.press('Control+z');
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
    assert.deepEqual(await geometry(),beforePointer,'Undo restores the pre-drag responsive geometry at 50% zoom');
    await editor.keyboard.press('Control+Shift+z');
    await editor.waitForFunction(({id,expected})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===expected.x&&el?.style.top===expected.y},{id:movableId,expected:afterPointer});
    assert.deepEqual(await geometry(),afterPointer,'Redo restores the exact 50% pointer drag');
    expectedGeometry=afterPointer;

    const beforeCancel=await geometry(),cancelHandle=editor.locator(`.canvas-keyboard-move[data-node-id="${movableId}"]`),cancelBox=await cancelHandle.boundingBox();
    assert.ok(cancelBox,'the selected node keeps its move handle after redo');
    await editor.evaluate(()=>{document.__testPointerId=null;document.addEventListener('pointerdown',event=>{document.__testPointerId=event.pointerId},{capture:true,once:true})});
    await editor.mouse.move(cancelBox.x+cancelBox.width/2,cancelBox.y+cancelBox.height/2);await editor.mouse.down();
    await editor.mouse.move(cancelBox.x+cancelBox.width/2+20,cancelBox.y+cancelBox.height/2+14,{steps:4});
    const cancelled=await cancelHandle.evaluate(element=>element.dispatchEvent(new PointerEvent('pointercancel',{pointerId:document.__testPointerId,pointerType:'mouse',bubbles:true,cancelable:true})));
    assert.equal(cancelled,true,'the pointercancel event reaches the canvas handler without being default-prevented');
    await editor.mouse.up();
    await editor.waitForFunction(({id,expected})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===expected.x&&el?.style.top===expected.y},{id:movableId,expected:beforeCancel});
    assert.deepEqual(await geometry(),beforeCancel,'pointercancel restores the canonical pre-drag position');
    assert.equal(writes.length,0,'a cancelled drag is not saved or published');

    await editor.locator('#zoomIn').click();
    await editor.waitForFunction(()=>document.querySelector('#zoom')?.textContent==='60%');
  }

  if(width<=850){
    const beforeTouch=await geometry(),handle=await move.boundingBox(),scale=Number((await editor.locator('#zoom').textContent()).replace('%',''))/100;
    assert.ok(handle&&scale>0,'the accessible Canvas move handle is available in the mobile viewport');
    const touch=await editor.context().newCDPSession(editor);
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:handle.x+handle.width/2,y:handle.y+handle.height/2,radiusX:2,radiusY:2,force:1}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:handle.x+handle.width/2+16*scale,y:handle.y+handle.height/2+16*scale,radiusX:2,radiusY:2,force:1}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await editor.waitForFunction(id=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el&&(el.style.left!=='13px'||el.style.top!=='34px')},movableId);
    const afterTouch=await geometry();
    assert.notDeepEqual(afterTouch,beforeTouch,'touch-dragging the labeled move handle updates the selected node through the canonical responsive command');
    assert.equal(writes.length,0,'touch movement remains a local draft until Save');
    await editor.keyboard.press('Control+z');
    await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.left==='13px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.top==='34px',movableId);
    assert.deepEqual(await geometry(),beforeTouch,'Undo restores the pre-touch geometry');
    assert.equal(writes.length,0,'Undo after touch movement never saves or publishes');
    await editor.keyboard.press('Control+Shift+z');
    await editor.waitForFunction(({id,expected})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===expected.x&&el?.style.top===expected.y},{id:movableId,expected:afterTouch});
    assert.deepEqual(await geometry(),afterTouch,'Redo restores the touch-moved geometry');
    expectedGeometry=afterTouch;
    await touch.detach();
  }

  const publicBefore=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual({x:publicBefore.data.content.nodes[movableId].responsive[activeDevice].x,y:publicBefore.data.content.nodes[movableId].responsive[activeDevice].y},{x:'12px',y:'24px'},'the public page remains at the last published position before Save and Publish');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false,'Save submits a draft only');
  const savedGeometry={x:draft.pages[pageId].nodes[movableId].responsive[activeDevice].x,y:draft.pages[pageId].nodes[movableId].responsive[activeDevice].y};
  assert.deepEqual(Object.fromEntries(Object.entries(savedGeometry).map(([axis,value])=>[axis,Number.parseFloat(value).toFixed(2)])),Object.fromEntries(Object.entries(expectedGeometry).map(([axis,value])=>[axis,Number.parseFloat(value).toFixed(2)])),'Save persists the touch-moved geometry within canvas precision');
  assert.deepEqual({x:draft.pages[pageId].nodes[movableId].responsive[otherDevice].x,y:draft.pages[pageId].nodes[movableId].responsive[otherDevice].y},{x:'72px',y:'84px'},'movement and Save leave the inactive responsive breakpoint unchanged');
  expectedGeometry=savedGeometry;
  assert.deepEqual({x:published.pages[pageId].nodes[movableId].responsive[activeDevice].x,y:published.pages[pageId].nodes[movableId].responsive[activeDevice].y},{x:'12px',y:'24px'},'draft Save leaves the published revision unchanged');
  assert.deepEqual({x:published.pages[pageId].nodes[movableId].responsive[otherDevice].x,y:published.pages[pageId].nodes[movableId].responsive[otherDevice].y},{x:'72px',y:'84px'},'the inactive breakpoint stays unchanged before Publish');
  await editor.reload();
  await editor.locator(`.node[data-node-id="${movableId}"]`).waitFor();
  if(width<=850){await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await editor.locator(`.node[data-node-id="${movableId}"][data-device="mobile"]`).waitFor()}
  assert.deepEqual(await roundedGeometry(),Object.fromEntries(Object.entries(expectedGeometry).map(([axis,value])=>[axis,Number.parseFloat(value).toFixed(2)])),'Save and reload preserve responsive geometry within canvas precision');
  const publicAfterSave=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual({x:publicAfterSave.data.content.nodes[movableId].responsive[activeDevice].x,y:publicAfterSave.data.content.nodes[movableId].responsive[activeDevice].y},{x:'12px',y:'24px'},'the public model is unchanged after draft Save');

  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true,'publishing is a separate explicit action');
  assert.deepEqual({x:published.pages[pageId].nodes[movableId].responsive[activeDevice].x,y:published.pages[pageId].nodes[movableId].responsive[activeDevice].y},expectedGeometry);
  assert.deepEqual({x:published.pages[pageId].nodes[movableId].responsive[otherDevice].x,y:published.pages[pageId].nodes[movableId].responsive[otherDevice].y},{x:'72px',y:'84px'},'publishing the active breakpoint preserves the other breakpoint');
  const publicAfterPublish=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual({x:publicAfterPublish.data.content.nodes[movableId].responsive[activeDevice].x,y:publicAfterPublish.data.content.nodes[movableId].responsive[activeDevice].y},expectedGeometry,'only explicit Publish updates the public page');

  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).click();
  assert.equal(await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).evaluate(row=>row.classList.contains('locked')),true);
  assert.equal(await editor.locator(`.canvas-keyboard-move[data-node-id="${locked.id}"]`).count(),0,'locked elements never render a move control');
  const lockedBefore={x:locked.responsive.desktop.x||'0px',y:locked.responsive.desktop.y||'0px'};
  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).focus();
  await editor.keyboard.press('ArrowLeft');
  assert.deepEqual({x:locked.responsive.desktop.x||'0px',y:locked.responsive.desktop.y||'0px'},lockedBefore,'layer-list navigation cannot move a locked canvas element');

  const backspaceRow=editor.locator(`.layer-row[data-node-id="${backspaceId}"]`);
  await backspaceRow.click();await backspaceRow.focus();await editor.keyboard.press('F2');
  const rename=editor.locator('#layersTree .layer-rename-editor input');
  await rename.waitFor({state:'visible'});await rename.press('Backspace');
  assert.equal(await editor.locator(`.layer-row[data-node-id="${backspaceId}"]`).count(),1,'Backspace stays in the focused layer-name input instead of deleting its element');
  assert.equal(await rename.count(),1);
  await rename.press('Escape');await backspaceRow.waitFor({state:'visible'});
  const lockedRow=editor.locator(`.layer-row[data-node-id="${locked.id}"]`);
  await lockedRow.focus();await editor.keyboard.press('Control+Space');
  await editor.keyboard.press('Delete');
  assert.equal(await backspaceRow.count(),1,'a mixed selection containing a locked element is rejected atomically');
  assert.equal(await lockedRow.count(),1);assert.equal(await backspaceRow.getAttribute('aria-selected'),'true');
  assert.equal(writes.length,2,'a rejected mixed selection cannot write to the draft or public page');
  await backspaceRow.click();
  await backspaceRow.focus();
  let deletePrompt='';
  const dismissSingleDelete=editor.waitForEvent('dialog').then(async dialog=>{deletePrompt=dialog.message();await dialog.dismiss()});
  await editor.keyboard.press('Backspace');await dismissSingleDelete;
  assert.match(deletePrompt,/1 réteg kerül törlésre/,'keyboard deletion previews the exact layer impact');
  assert.match(deletePrompt,/nincs hivatkozás a törölt rétegekre/,'keyboard deletion reports that no Page Action dependants will change');
  assert.match(deletePrompt,/külön Publish után változik/,'keyboard deletion explains the draft-only effect before changing the page');
  await backspaceRow.waitFor({state:'visible'});
  assert.equal(writes.length,2,'dismissing the destructive confirmation leaves the draft unchanged');
  const acceptSingleDelete=editor.waitForEvent('dialog').then(dialog=>dialog.accept());
  await editor.keyboard.press('Backspace');await acceptSingleDelete;
  await editor.locator(`.layer-row[data-node-id="${backspaceId}"]`).waitFor({state:'detached'});
  assert.equal(writes.length,2,'Backspace deletion is local to the draft');
  await editor.keyboard.press('Control+z');await backspaceRow.waitFor({state:'visible'});
  assert.equal(await editor.locator(`.layer-row[data-node-id="${backspaceId}"]`).getAttribute('aria-selected'),'true','Undo restores the deleted node and its selection');
  assert.equal(await editor.locator(`.node[data-node-id="${backspaceId}"]`).evaluate(node=>node.classList.contains('selected')),true,'Undo restores the same selection in Canvas');
  assert.equal(await editor.locator('#inspectorBody .inspector-selection b').textContent(),'Backspace cél','Undo restores the same selection in Inspector');

  const rootRow=editor.locator(`.layer-row[data-node-id="${rootId}"]`);
  await backspaceRow.focus();await editor.keyboard.press('Home');
  await rootRow.waitFor();await editor.keyboard.press('Delete');
  assert.equal(await rootRow.count(),1,'Delete never removes the page root');
  assert.equal(writes.length,2);

  const movableRow=editor.locator(`.layer-row[data-node-id="${movableId}"]`),deleteRow=editor.locator(`.layer-row[data-node-id="${deleteId}"]`);
  await movableRow.click();await deleteRow.focus();await editor.keyboard.press('Control+Space');
  assert.equal(await movableRow.getAttribute('aria-selected'),'true');assert.equal(await deleteRow.getAttribute('aria-selected'),'true');
  assert.match(await deleteRow.getAttribute('aria-keyshortcuts'),/Delete Backspace/,'the layer row announces its deletion alternatives');
  assert.match(await deleteRow.getAttribute('aria-description'),/Delete vagy Backspace.*zárolt/i,'assistive technology explains the deletion guard');
  let multiDeletePrompt='';
  const dismissMultiDelete=editor.waitForEvent('dialog').then(async dialog=>{multiDeletePrompt=dialog.message();await dialog.dismiss()});
  await editor.keyboard.press('Delete');await dismissMultiDelete;
  assert.match(multiDeletePrompt,/3 réteg kerül törlésre/,'multi-delete confirmation includes selected roots and their complete subtree');
  assert.match(multiDeletePrompt,/nincs hivatkozás a törölt rétegekre/,'multi-delete dependency preview reports the complete no-reference result');
  assert.match(multiDeletePrompt,/külön Publish után változik/,'multi-delete preview preserves the draft-only warning');
  assert.equal(await movableRow.count(),1);assert.equal(await deleteRow.count(),1);assert.equal(await editor.locator(`.layer-row[data-node-id="${deleteChildId}"]`).count(),1);
  assert.equal(writes.length,2,'canceling a multi-delete does not mutate or persist the draft');
  const acceptMultiDelete=editor.waitForEvent('dialog').then(dialog=>dialog.accept());
  await editor.keyboard.press('Delete');await acceptMultiDelete;
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).waitFor({state:'detached'});
  await editor.locator(`.layer-row[data-node-id="${deleteId}"]`).waitFor({state:'detached'});
  await editor.locator(`.layer-row[data-node-id="${deleteChildId}"]`).waitFor({state:'detached'});
  assert.equal(await editor.evaluate(()=>document.activeElement?.dataset.nodeId),rootId,'deleting a focused layer range moves focus to its surviving parent');
  assert.equal(writes.length,2,'multi-delete does not save or publish');
  await editor.keyboard.press('Control+z');
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).waitFor({state:'visible'});
  await editor.locator(`.layer-row[data-node-id="${deleteId}"]`).waitFor({state:'visible'});
  await editor.locator(`.layer-row[data-node-id="${deleteChildId}"]`).waitFor({state:'visible'});
  assert.equal(await movableRow.getAttribute('aria-selected'),'true');assert.equal(await deleteRow.getAttribute('aria-selected'),'true','Undo restores the complete multi-selection');
  assert.equal(await editor.locator(`.node[data-node-id="${movableId}"]`).evaluate(node=>node.classList.contains('selected')),true,'Undo restores the first selected node in Canvas');
  assert.equal(await editor.locator(`.node[data-node-id="${deleteId}"]`).evaluate(node=>node.classList.contains('selected')),true,'Undo restores the complete selection in Canvas');
  assert.equal(await editor.locator('.multi-inspector').count(),1,'Undo restores the matching multi-selection Inspector');
  await editor.keyboard.press('Control+Shift+z');
  await editor.locator(`.layer-row[data-node-id="${movableId}"]`).waitFor({state:'detached'});
  await editor.locator(`.layer-row[data-node-id="${deleteId}"]`).waitFor({state:'detached'});
  await editor.locator(`.layer-row[data-node-id="${deleteChildId}"]`).waitFor({state:'detached'});
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,3);assert.equal(writes[2].publish,false,'Save stores keyboard deletion only as a draft');
  assert.equal(draft.pages[pageId].nodes[movableId],undefined);assert.equal(draft.pages[pageId].nodes[deleteId],undefined);
  assert.equal(draft.pages[pageId].nodes[deleteChildId],undefined,'deleting a parent removes its complete subtree from the draft');
  assert.ok(published.pages[pageId].nodes[movableId]);assert.ok(published.pages[pageId].nodes[deleteId],'Save leaves both published elements intact');
  assert.ok(published.pages[pageId].nodes[deleteChildId],'Save does not remove a published descendant');
  await editor.reload();
  assert.equal(await editor.locator(`.layer-row[data-node-id="${movableId}"]`).count(),0,'the saved draft deletion survives reload');
  assert.equal(await editor.locator(`.layer-row[data-node-id="${deleteChildId}"]`).count(),0,'the full saved subtree deletion survives reload');
  assert.equal((await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()))).data.content.nodes[movableId].id,movableId,'the live page is not altered by draft reload');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Publikálva'));
  assert.equal(writes.length,4);assert.equal(writes[3].publish,true,'only explicit Publish applies the deletions to the public revision');
  assert.equal(published.pages[pageId].nodes[movableId],undefined);assert.equal(published.pages[pageId].nodes[deleteId],undefined);
  assert.equal(published.pages[pageId].nodes[deleteChildId],undefined,'only explicit Publish removes the previously live subtree');
  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).focus();await editor.keyboard.press('Backspace');
  assert.equal(await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).count(),1,'a locked selected element cannot be removed by Backspace');
  assert.equal(writes.length,4,'a rejected locked-element deletion cannot submit a write');
  assert.deepEqual(errors,[]);
});

for(const width of [320,390,1366])test(`selected Canvas element can be resized and clamped with the keyboard at ${width}px without implicit publishing`,async t=>{
  const state=createEditorState(createDocument()),page=activePage(state),pageId=page.id,rootId=page.rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});
  const resizeId=state.selection.primaryId,resizeNode=page.nodes[resizeId];
  execute(state,{type:'element.update',payload:{nodeId:resizeId,patch:{name:'Méretezhető cím'}}});
  for(const device of ['desktop','mobile'])execute(state,{type:'responsive.set',payload:{nodeId:resizeId,device,patch:{x:'12px',y:'24px',width:'120px',height:'80px'}}});
  const minimum=createNode(NODE_TYPES.TEXT,{name:'Minimum méret',parentId:rootId});
  page.nodes[minimum.id]=minimum;page.nodes[rootId].children.push(minimum.id);
  for(const device of ['desktop','mobile'])execute(state,{type:'responsive.set',payload:{nodeId:minimum.id,device,patch:{width:'25px',height:'25px'}}});
  const locked=createNode(NODE_TYPES.TEXT,{name:'Zárolt méret',parentId:rootId,locked:true});
  page.nodes[locked.id]=locked;page.nodes[rootId].children.push(locked.id);
  execute(state,{type:'selection.set',payload:{ids:[resizeId],primaryId:resizeId}});

  let draft=structuredClone(state.document),published=structuredClone(draft),revision=1;
  const lockedSizeBefore=structuredClone(draft.pages[pageId].nodes[locked.id].responsive);
  const writes=[],errors=[],htmlRoot=publicRoot;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'keyboard-resize',title:'Billentyűzetes méretezés',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'keyboard-resize',title:'Billentyűzetes méretezés',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/public/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'SANCI9517'}});
    const asset=url.pathname==='/p/keyboard-resize'?'/visual-page.html':url.pathname,file=resolve(htmlRoot,'.'+asset);
    if(!file.startsWith(htmlRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await editor.locator(`.node[data-node-id="${resizeId}"]`).waitFor();
  await editor.waitForFunction(()=>typeof window.sanciEditor?.showLeftTab==='function'&&document.querySelector('#saveStatus')?.textContent==='Mentve');
  const activeDevice=width<=850?'mobile':'desktop';
  if(activeDevice==='mobile'){await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await editor.locator(`.node[data-node-id="${resizeId}"][data-device="mobile"]`).waitFor();}
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${resizeId}"]`).click();
  const handle=editor.locator(`.canvas-resize-handle[data-node-id="${resizeId}"]`);
  await handle.waitFor({state:'visible'});
  assert.equal(await handle.getAttribute('aria-label'),'Méretezhető cím elem átméretezése');
  assert.match(await handle.getAttribute('aria-keyshortcuts'),/ArrowLeft.*Shift\+ArrowDown/);
  assert.match(await handle.getAttribute('aria-description'),/szélesség.*magasság.*24 képpont/);
  const handleBounds=await handle.boundingBox();
  assert.ok(handleBounds.width>=24,`the touch target is at least 24 CSS pixels (got ${handleBounds.width.toFixed(2)}px)`);
  assert.equal(await editor.locator(`.canvas-resize-handle[data-node-id="${rootId}"]`).count(),0,'the page root cannot be resized');
  const size=async id=>editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>({width:el.style.width,height:el.style.height}));
  assert.deepEqual(await size(resizeId),{width:'120px',height:'80px'});
  if(activeDevice==='mobile'){await editor.locator('#editorMenu').click();await editor.waitForFunction(()=>document.querySelector('.canvas-area')?.inert===false)}
  await handle.focus();
  await editor.keyboard.press('ArrowRight');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.width==='121px',resizeId);
  await editor.keyboard.press('Shift+ArrowDown');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.height==='90px',resizeId);
  await editor.keyboard.press('Control+ArrowRight');
  assert.deepEqual(await size(resizeId),{width:'121px',height:'90px'},'system-modified keys are not intercepted');
  await editor.keyboard.press('Shift+ArrowLeft');
  await editor.keyboard.press('ArrowUp');
  assert.deepEqual(await size(resizeId),{width:'111px',height:'89px'},'arrows resize the matching dimension by 1px or 10px');
  assert.equal(await editor.evaluate(()=>document.activeElement?.classList.contains('canvas-resize-handle')),true,'a rerender preserves focus on the resize handle');
  assert.match(await editor.locator('#saveStatus').textContent(),/Nem mentett módosítás.*méret: 111 × 89 px/,'the live region announces the draft size');
  assert.equal(writes.length,0,'keyboard resizing changes only the local Page Model');
  await editor.keyboard.press('Control+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.width==='120px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.height==='80px',resizeId);
  await editor.keyboard.press('Control+Shift+z');
  await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.width==='111px'&&document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.style.height==='89px',resizeId);
  assert.equal(writes.length,0,'Undo and Redo remain local');

  const publicBefore=await editor.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.deepEqual({width:publicBefore.data.content.nodes[resizeId].responsive[activeDevice].width,height:publicBefore.data.content.nodes[resizeId].responsive[activeDevice].height},{width:'120px',height:'80px'},'the published page remains unchanged before explicit Save and Publish');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false,'Save submits a draft only');
  assert.deepEqual({width:draft.pages[pageId].nodes[resizeId].responsive[activeDevice].width,height:draft.pages[pageId].nodes[resizeId].responsive[activeDevice].height},{width:'111px',height:'89px'});
  assert.deepEqual({width:published.pages[pageId].nodes[resizeId].responsive[activeDevice].width,height:published.pages[pageId].nodes[resizeId].responsive[activeDevice].height},{width:'120px',height:'80px'},'draft Save leaves the published revision unchanged');
  await editor.reload();
  await editor.locator(`.node[data-node-id="${resizeId}"]`).waitFor();
  if(activeDevice==='mobile'){await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await editor.locator(`.node[data-node-id="${resizeId}"][data-device="mobile"]`).waitFor();}
  assert.deepEqual(await size(resizeId),{width:'111px',height:'89px'},'Save and reload preserve active responsive dimensions');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true,'publishing is a separate explicit action');
  assert.deepEqual({width:published.pages[pageId].nodes[resizeId].responsive[activeDevice].width,height:published.pages[pageId].nodes[resizeId].responsive[activeDevice].height},{width:'111px',height:'89px'});

  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${minimum.id}"]`).click();
  const minimumHandle=editor.locator(`.canvas-resize-handle[data-node-id="${minimum.id}"]`);
  await minimumHandle.waitFor({state:'visible'});
  if(activeDevice==='mobile'){await editor.locator('#editorMenu').click();await editor.waitForFunction(()=>document.querySelector('.canvas-area')?.inert===false)}
  await minimumHandle.focus();
  await editor.keyboard.press('ArrowLeft');await editor.keyboard.press('ArrowUp');
  await editor.keyboard.press('ArrowLeft');await editor.keyboard.press('ArrowUp');
  assert.deepEqual(await size(minimum.id),{width:'24px',height:'24px'},'width and height clamp at the 24px minimum');
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).click();
  assert.equal(await editor.locator(`.canvas-resize-handle[data-node-id="${locked.id}"]`).count(),0,'locked nodes do not expose a resize control');
  await editor.locator(`.layer-row[data-node-id="${locked.id}"]`).focus();await editor.keyboard.press('ArrowLeft');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,3);assert.equal(writes[2].publish,false);
  assert.deepEqual({width:draft.pages[pageId].nodes[minimum.id].responsive[activeDevice].width,height:draft.pages[pageId].nodes[minimum.id].responsive[activeDevice].height},{width:'24px',height:'24px'});
  assert.deepEqual({width:published.pages[pageId].nodes[minimum.id].responsive[activeDevice].width,height:published.pages[pageId].nodes[minimum.id].responsive[activeDevice].height},{width:'25px',height:'25px'},'the clamped dimensions stay unpublished until another explicit Publish');
  assert.deepEqual(draft.pages[pageId].nodes[locked.id].responsive,lockedSizeBefore,'a locked node keeps its original responsive dimensions');
  assert.deepEqual(errors,[]);
});
