import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

// Real mouse, keyboard and CDP touch gestures use the same canonical model
// command, authored min/max bounds and responsive device isolation.
test('canvas resize respects authored constraints and an accessible session-only aspect lock',async t=>{
  const state=createEditorState(createDocument()),p=activePage(state),pageId=p.id;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:p.rootId,name:'Méretezhető elem',props:{text:'Resize target'}}});
  const nodeId=state.selection.primaryId;
  const bounds={width:'120px',height:'80px',minWidth:'96px',maxWidth:'156px',minHeight:'64px',maxHeight:'104px',padding:'8px',borderWidth:'2px',borderStyle:'solid'};
  execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:bounds}});
  execute(state,{type:'responsive.set',payload:{nodeId,device:'mobile',patch:{...bounds,width:'108px',height:'72px'}}});
  assert.equal(p.nodes[nodeId].responsive.mobile.width,'108px','fixture includes explicit independent mobile width');
  let draft=structuredClone(state.document),published=structuredClone(draft),version=1;const writes=[],errors=[],preferenceMethods=[];
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}))};
    // Verified actor; intentionally unavailable preference service exercises
    // the supported owner-specific device fallback, not an ambiguous session.
    if(url.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'resize-fixture-editor'}});
    if(url.pathname==='/api/admin/editor/preferences'){
      preferenceMethods.push(req.method);res.statusCode=503;
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:false,error:{code:'PREFERENCES_UNAVAILABLE'}}));
    }
    if(url.pathname==='/api/admin/pages')return json(url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'resize',title:'Resize test',content:draft,revision:version,isPublished:true,publishedRevisionId:'r1'}]);
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({page:{id:pageId,version,document:draft,publishedRevisionId:'r1'},revisions:[{id:'r'+version,version}]});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);return json({pageId,version,revisionId:'r'+version,published:Boolean(request.publish)});
    }
    if(url.pathname==='/api/public/pages')return json({id:pageId,slug:'resize',title:'Resize test',description:'',content:published.pages[pageId]});
    if(url.pathname==='/p/resize'){
      const html=(await readFile(resolve(publicDir,'visual-page.html'),'utf8')).replace('data-sanci-shell="__SANCI_SHELL__"','data-sanci-shell="0"');
      res.setHeader('content-type','text/html');return res.end(html);
    }
    if(url.pathname.startsWith('/api/'))return json({});
    const file=resolve(publicDir,'.'+url.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base=`http://127.0.0.1:${server.address().port}/editor-v2/index.html`;
  const nodeSelector=`.node[data-node-id="${nodeId}"]`,handleSelector=`.canvas-resize-handle[data-node-id="${nodeId}"]`;
  const setup=async(page,device)=>{
    page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base);await page.locator(nodeSelector).waitFor();
    await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready'&&document.querySelector('#saveStatus')?.textContent==='Mentve');
    if(device==='mobile'){await page.locator('.canvas-device-btn[data-device="mobile"]').tap();await page.locator(nodeSelector+'[data-device="mobile"]').waitFor();}
    await page.locator('#fitCanvas').click();
    await page.locator(nodeSelector).dispatchEvent('click',{bubbles:true});
    await page.locator(handleSelector).waitFor({state:'visible'});
  };
  const size=page=>page.locator(nodeSelector).evaluate(el=>({width:Number.parseFloat(getComputedStyle(el).width),height:Number.parseFloat(getComputedStyle(el).height)}));
  const closeTo=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<.05,`${message}: ${actual} != ${expected}`);
  const assertSize=async(page,width,height)=>{const actual=await size(page);closeTo(actual.width,width,'border-box width');closeTo(actual.height,height,'border-box height')};
  const assertPublicSize=async(page,width,height)=>{const actual=await publicSize(page);closeTo(actual.width,width,'public border-box width');closeTo(actual.height,height,'public border-box height')};
  const openPublic=async(viewport)=>{
    const page=await browser.newPage({viewport});page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push('public renderer: '+error.message));page.on('console',message=>{if(message.type()==='error')errors.push('public console: '+message.text())});
    await page.goto(`http://127.0.0.1:${server.address().port}/p/resize`);
    try{await page.locator(`#content-canvas [data-node-id="${nodeId}"]`).waitFor({state:'visible'});}catch(error){const pageState=await page.evaluate(()=>({title:document.title,body:document.body.innerText.slice(0,800),shell:document.body.dataset.sanciShell,renderer:typeof window.renderPage}));throw new Error(`Public renderer did not mount node: ${JSON.stringify(pageState)}; console=${JSON.stringify(errors)}; cause=${error.message}`)}
    return page;
  };
  const publicSize=page=>page.locator(`#content-canvas [data-node-id="${nodeId}"]`).evaluate(el=>({width:Number.parseFloat(getComputedStyle(el).width),height:Number.parseFloat(getComputedStyle(el).height)}));
  const toggle=async(page,id,expected)=>{
    const menu=page.locator('#canvasAlignmentMenu');await menu.click();
    const control=page.locator('#'+id);await control.scrollIntoViewIfNeeded();
    assert.equal(await control.isEnabled(),true,'verified actor can use device fallback when account preferences are unavailable');
    await control.focus();await page.keyboard.press('Space');
    assert.equal(await control.getAttribute('aria-pressed'),String(expected));await menu.click();
  };
  const dragPoint=async page=>{
    const handle=page.locator(handleSelector);await handle.scrollIntoViewIfNeeded();
    const r=await handle.boundingBox();const {x,y}={x:r.x+r.width/2,y:r.y+r.height/2};
    assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('.canvas-resize-handle')?.dataset.nodeId,{x,y}),nodeId,'gesture starts on actual resize control');
    const scale=await page.locator('.page-canvas').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a);
    return {x,y,scale};
  };
  const drag=async(page,dx,dy,{shift=false}={})=>{
    const {x,y,scale}=await dragPoint(page);if(shift)await page.keyboard.down('Shift');
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx*scale,y+dy*scale,{steps:6});await page.mouse.up();
    if(shift)await page.keyboard.up('Shift');
  };
  const undo=async page=>{await page.locator('#undo').click();await assertSize(page,120,80)};
  const desktop=await browser.newPage({viewport:{width:1366,height:900}});
  await setup(desktop,'desktop');await assertSize(desktop,120,80);
  await toggle(desktop,'canvasSnapToggle',false);
  await drag(desktop,90,-70);await assertSize(desktop,156,64); // author limits, not the unconstrained pointer intent
  await undo(desktop);
  await drag(desktop,30,0,{shift:true});await assertSize(desktop,150,100); // Shift temporarily locks ratio
  await undo(desktop);
  await toggle(desktop,'canvasAspectLockToggle',true);
  await drag(desktop,30,0,{shift:true});await assertSize(desktop,150,80); // Shift releases the explicit pointer lock temporarily
  await undo(desktop);
  const handle=desktop.locator(handleSelector);await handle.focus();
  await desktop.keyboard.press('Shift+ArrowRight');await assertSize(desktop,130,130/1.5);
  await desktop.keyboard.press('Shift+ArrowDown');const keyboardSize=await size(desktop);
  closeTo(keyboardSize.width/keyboardSize.height,1.5,'keyboard proportional ratio');
  assert.equal(await desktop.evaluate(()=>document.activeElement?.classList.contains('canvas-resize-handle')),true,'keyboard rerender retains focused resize handle');
  await desktop.keyboard.press('Control+z');await assertSize(desktop,120,80);
  // Snap only one axis while proportional; the other follows the ratio.
  await toggle(desktop,'canvasSnapToggle',true);
  await drag(desktop,29,0);await assertSize(desktop,152,152/1.5);
  await undo(desktop);
  await drag(desktop,90,20);await assertSize(desktop,156,104);
  await handle.focus();await desktop.keyboard.press('Shift+ArrowRight');await assertSize(desktop,156,104);
  await desktop.keyboard.press('Control+z');await assertSize(desktop,120,80); // a bound-blocked no-op must not create history
  await desktop.keyboard.press('Control+Shift+z');await assertSize(desktop,156,104);
  // Escape aborts an in-flight pointer resize, restoring the transient preview
  // before any Page Model command or Save can run.
  const desktopBeforeEscapeResize=await size(desktop),escapeResizeRect=await handle.boundingBox(),escapeResizePointerId=992;
  const escapeResizeStart={x:escapeResizeRect.x+escapeResizeRect.width/2,y:escapeResizeRect.y+escapeResizeRect.height/2};
  await handle.evaluate((el,{x,y,pointerId})=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:x,clientY:y})),{...escapeResizeStart,pointerId:escapeResizePointerId});
  await desktop.locator(nodeSelector).evaluate((el,{x,y,pointerId})=>el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:x+36,clientY:y+12})),{...escapeResizeStart,pointerId:escapeResizePointerId});
  const transientEscapeResize=await size(desktop);assert.ok(transientEscapeResize.width>120&&transientEscapeResize.height>80,'Escape test starts with a real transient resize preview');
  await desktop.keyboard.press('Escape');await assertSize(desktop,desktopBeforeEscapeResize.width,desktopBeforeEscapeResize.height);
  assert.equal(writes.length,0,'Escape resize cancellation remains draft-only and does not call Save');
  const beforeLostCaptureResize=await size(desktop),lostCaptureHandle=desktop.locator(handleSelector),lostCapturePoint=await dragPoint(desktop);
  await lostCaptureHandle.evaluate(el=>el.addEventListener('pointerdown',event=>{window.__resizeLostCapturePointerId=event.pointerId},{once:true}));
  await desktop.mouse.move(lostCapturePoint.x,lostCapturePoint.y);
  await desktop.mouse.down();await desktop.mouse.move(lostCapturePoint.x-36*lostCapturePoint.scale,lostCapturePoint.y-18*lostCapturePoint.scale,{steps:4});
  const lostCapturePreview=await size(desktop);assert.ok(lostCapturePreview.width<beforeLostCaptureResize.width,'native resize creates a preview before capture is lost');
  const resizeLostCapturePointerId=await desktop.evaluate(()=>window.__resizeLostCapturePointerId);
  assert.equal(await lostCaptureHandle.evaluate((el,id)=>el.hasPointerCapture(id),resizeLostCapturePointerId),true,'the resize handle owns native pointer capture during resize');
  await lostCaptureHandle.evaluate((el,id)=>el.dispatchEvent(new PointerEvent('lostpointercapture',{bubbles:true,pointerId:id,pointerType:'mouse'})),resizeLostCapturePointerId);
  await assertSize(desktop,beforeLostCaptureResize.width,beforeLostCaptureResize.height);
  await desktop.mouse.up();
  assert.equal(writes.length,0,'lostpointercapture resize rollback does not call Save');
  // Changing the responsive device during a live pointer preview cancels the
  // gesture before its stale pointerup can commit geometry to either device.
  const desktopBeforeViewportResize=await size(desktop);
  const resizeRect=await handle.boundingBox(),pointerId=991;
  const resizeStart={x:resizeRect.x+resizeRect.width/2,y:resizeRect.y+resizeRect.height/2};
  await handle.evaluate((el,{x,y,pointerId})=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:x,clientY:y})),{...resizeStart,pointerId});
  await desktop.locator(nodeSelector).evaluate((el,{x,y,pointerId})=>el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:x+36,clientY:y+12})),{...resizeStart,pointerId});
  const transientResize=await size(desktop);assert.ok(transientResize.width>120&&transientResize.height>80,'the viewport-switch test starts from a real transient resize preview');
  await desktop.locator('.canvas-device-btn[data-device="mobile"]').click();
  await desktop.locator(nodeSelector+'[data-device="mobile"]').waitFor();await assertSize(desktop,108,72);
  await desktop.locator(nodeSelector+'[data-device="mobile"]').dispatchEvent('pointerup',{bubbles:true,pointerId,pointerType:'mouse',button:0,clientX:resizeStart.x+36,clientY:resizeStart.y+12});
  await desktop.locator('.canvas-device-btn[data-device="desktop"]').click();
  await desktop.locator(nodeSelector+'[data-device="desktop"]').waitFor();await assertSize(desktop,desktopBeforeViewportResize.width,desktopBeforeViewportResize.height);
  assert.equal(draft.pages[pageId].nodes[nodeId].responsive.mobile.width,'108px','a stale pointerup cannot commit the cancelled desktop preview into mobile geometry');
  assert.equal(draft.pages[pageId].nodes[nodeId].responsive.desktop.width,'120px','viewport cancellation leaves the authored desktop geometry intact');
  assert.equal(writes.length,0,'constraints and tool preference interactions remain local');
  await desktop.locator('#save').click();await desktop.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false);
  assert.deepEqual({width:draft.pages[pageId].nodes[nodeId].responsive.desktop.width,height:draft.pages[pageId].nodes[nodeId].responsive.desktop.height},{width:'156px',height:'104px'},'saved model agrees with actual constrained border box');
  assert.equal(published.pages[pageId].nodes[nodeId].responsive.desktop.width,'120px','Save never publishes');
  const desktopPublicAfterSave=await desktop.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.equal(desktopPublicAfterSave.data.content.nodes[nodeId].responsive.desktop.width,'120px','desktop Save leaves the public renderer on the prior revision');
  const publicDesktopBeforePublish=await openPublic({width:1366,height:900});await assertPublicSize(publicDesktopBeforePublish,120,80);
  await desktop.reload();await desktop.locator(nodeSelector).waitFor();await assertSize(desktop,156,104);
  assert.equal(await desktop.locator('#canvasAspectLockToggle').getAttribute('aria-pressed'),'false','aspect lock is a session UI control, not an authored or account preference');
  await desktop.close();

  const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const mobile=await mobileContext.newPage();await setup(mobile,'mobile');await assertSize(mobile,108,72);
  await toggle(mobile,'canvasSnapToggle',false);await toggle(mobile,'canvasAspectLockToggle',true);
  const cdp=await mobileContext.newCDPSession(mobile);
  const touch=async(dx,dy,cancelled=false)=>{
    const {x,y,scale}=await dragPoint(mobile);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*scale*i/5,y:y+dy*scale*i/5,id:1}]});
    if(cancelled)assert.ok((await size(mobile)).width>108,'the cancelled touch gesture genuinely previewed a resize');
    await cdp.send('Input.dispatchTouchEvent',{type:cancelled?'touchCancel':'touchEnd',touchPoints:[]});
  };
  await touch(50,0,true);await assertSize(mobile,108,72);
  await touch(50,0);await assertSize(mobile,156,104);
  await mobile.locator('#save').click();await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,2);
  assert.equal(draft.pages[pageId].nodes[nodeId].responsive.mobile.width,'156px');
  assert.equal(draft.pages[pageId].nodes[nodeId].responsive.mobile.height,'104px');
  assert.equal(draft.pages[pageId].nodes[nodeId].responsive.desktop.width,'156px');
  assert.equal(published.pages[pageId].nodes[nodeId].responsive.mobile.width,'108px');
  assert.equal(published.pages[pageId].nodes[nodeId].responsive.desktop.width,'120px','both breakpoint edits remain draft-only before explicit Publish');
  const mobilePublicAfterSave=await mobile.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.equal(mobilePublicAfterSave.data.content.nodes[nodeId].responsive.mobile.width,'108px','mobile Save leaves public mobile geometry unchanged');
  assert.equal(mobilePublicAfterSave.data.content.nodes[nodeId].responsive.desktop.width,'120px','mobile Save leaves public desktop geometry unchanged');

  await mobile.reload();await mobile.locator(nodeSelector).waitFor();
  await mobile.locator('.canvas-device-btn[data-device="mobile"]').tap();
  await mobile.locator(nodeSelector+'[data-device="mobile"]').waitFor();await assertSize(mobile,156,104);
  const mobilePublicAfterReload=await mobile.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.equal(mobilePublicAfterReload.data.content.nodes[nodeId].responsive.mobile.width,'108px','reloaded draft does not change the published revision');
  const publicMobileBeforePublish=await openPublic({width:390,height:844});await assertPublicSize(publicMobileBeforePublish,108,72);
  await mobile.locator('#publish').click();await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Publikálva'));
  assert.equal(writes.length,3);assert.equal(writes[2].publish,true,'mobile geometry publication is a separate, explicit operation');
  const publicAfterPublish=await mobile.evaluate(async()=>fetch('/api/public/pages').then(response=>response.json()));
  assert.equal(publicAfterPublish.data.content.nodes[nodeId].responsive.mobile.width,'156px','explicit Publish updates the mobile responsive geometry');
  assert.equal(publicAfterPublish.data.content.nodes[nodeId].responsive.desktop.width,'156px','explicit Publish updates the saved desktop geometry too');
  await Promise.all([publicDesktopBeforePublish.reload(),publicMobileBeforePublish.reload()]);
  await assertPublicSize(publicDesktopBeforePublish,156,104);
  await assertPublicSize(publicMobileBeforePublish,156,104);
  assert.deepEqual(errors,[]);
  assert.ok(preferenceMethods.includes('GET'),'fixture exercised account preference hydration');
  assert.ok(preferenceMethods.every(method=>method==='GET'),'unavailable account preferences are not written or retried; geometry controls remain local');
  await mobileContext.close();
});
