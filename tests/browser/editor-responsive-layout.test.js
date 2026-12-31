import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import {LAYOUT_PRESETS} from '../../public/editor-v2/core/layout-presets.js?v=20261205-public-parity-v1';

test('responsive layout recipes preserve draft/public isolation and match real Flex/Grid geometry at all breakpoints',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  const rootId=activePage(model).rootId;
  execute(model,{type:'element.add',payload:{type:'container',parentId:rootId,name:'Bemutatkozó elrendezés',style:{width:'320px',padding:'16px',backgroundColor:'#eef2ff',color:'#123456'}}});
  const layoutId=model.selection.primaryId,children=[];
  for(const text of ['Első tartalom','Második tartalom','Harmadik tartalom']){
    execute(model,{type:'element.add',payload:{type:'text',parentId:layoutId,props:{text},style:{fontSize:'16px',lineHeight:'1.25',padding:'4px'}}});children.push(model.selection.primaryId);
  }
  execute(model,{type:'element.add',payload:{type:'grid',parentId:rootId,name:'Régi elrendezés',style:{width:'320px',display:'grid',gridTemplateColumns:'1fr 1fr'}}});
  const legacyId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'text',parentId:legacyId,props:{text:'Megmaradó régi elem'}}});
  let draft=structuredClone(model.document),published=structuredClone(model.document),version=1;
  const posts=[];
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(root,'.'+path);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),publicPage=await browser.newPage();
  editor.setDefaultTimeout(15000);publicPage.setDefaultTimeout(15000);editor.setDefaultNavigationTimeout(30000);publicPage.setDefaultNavigationTimeout(30000);
  const errors=[];editor.on('pageerror',error=>errors.push(error.message));publicPage.on('pageerror',error=>errors.push(error.message));
  const canvasNode=id=>editor.locator(`.node[data-node-id="${id}"]`);
  const publicNode=id=>publicPage.locator(`.visual-editor-node[data-node-id="${id}"]`);
  const select=async id=>{await canvasNode(id).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click()};
  const openGroup=async name=>{const title=editor.locator('.inspector-group-title').filter({has:editor.getByText(name,{exact:true})});if(await title.getAttribute('aria-expanded')==='false')await title.click()};
  const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(p=>document.querySelector('#saveStatus').textContent.startsWith(p?'Publikálva':'Mentve'),publish)};
  const assertPropertyRoute=async(field,key)=>{
    assert.equal(await field.getAttribute('data-property-command'),'responsive.set',`${key}: Inspector exposes the responsive command route`);
    assert.equal(await field.getAttribute('data-property-key'),key,`${key}: Inspector exposes the Page Model key`);
  };
  const metrics=el=>{const css=getComputedStyle(el);return Object.fromEntries(['display','flexDirection','justifyContent','alignItems','flexWrap','gap','rowGap','columnGap','gridTemplateColumns','gridTemplateRows','padding','width','height'].map(key=>[key,css[key]]))};
  const geometry=el=>{const box=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return {width:box.width,left:box.left-parent.left,top:box.top-parent.top}};
  await editor.goto(base+'/editor-v2/index.html');await select(children[0]);
  if(!await editor.locator('#canvasViewportMenu').evaluate(el=>el.open))await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill('701');await editor.locator('#applyCanvasWidth').click();
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-device'),'tablet',`custom 701px: ${await editor.locator('#canvasSizeError').textContent()}, status ${await editor.locator('#saveStatus').textContent()}, input ${await editor.locator('#canvasWidth').inputValue()}`);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),701);
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true,'custom size preserves selection');
  await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill('100');await editor.locator('#applyCanvasWidth').click();
  assert.equal(await editor.locator('#canvasWidth').getAttribute('aria-invalid'),'true');assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),701);
  await editor.locator('#resetCanvasWidth').click();assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),768);
  await editor.locator('#canvasMode').click();await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  await editor.locator('#canvasMode').click();await editor.locator('#canvasDevicePreset').selectOption('compact-phone');
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-device'),'mobile');
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),320);
  await editor.locator('#canvasMode').click();await editor.locator('#canvasWidthRange').evaluate(el=>{el.value='430';el.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.equal(await editor.locator('#canvasWidth').inputValue(),'430');
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),320,'slider changes only the pending field until Apply');
  await editor.locator('#applyCanvasWidth').click();assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),430);
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true);
  await editor.locator('#canvasMode').click();
  assert.equal(await editor.locator('#canvasHeight').inputValue(),'568','device preset supplies height as well as width');
  await editor.locator('#canvasHeight').fill('100');await editor.locator('#applyCanvasWidth').click();
  assert.equal(await editor.locator('#canvasHeight').getAttribute('aria-invalid'),'true');
  await editor.locator('#canvasHeight').fill('1800');await editor.locator('#canvasFoldToggle').check();await editor.locator('#applyCanvasWidth').click();
  const fold=editor.locator('.canvas-viewport-fold');
  assert.equal(await fold.getAttribute('data-viewport-height'),'1800');
  assert.equal(await fold.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.ok(await editor.locator('.page-canvas').evaluate(el=>el.offsetHeight>=1800),'longer viewport expands workspace');
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true);
  await editor.locator('#canvasMode').click();await editor.locator('#canvasHeight').fill('568');await editor.locator('#rotateCanvasViewport').click();
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),568);
  assert.equal(await fold.getAttribute('data-viewport-height'),'430');
  assert.ok(await editor.locator('.page-canvas').evaluate(el=>el.offsetHeight>=844),'short viewport does not crop page');
  await editor.locator('#canvasMode').click();await editor.locator('#resetCanvasWidth').click();
  assert.equal(await fold.count(),0);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),390);
  await editor.locator('#canvasMode').click();await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill('701');await editor.locator('#applyCanvasWidth').click();
  const resizeHandle=editor.locator('.canvas-viewport-resize');assert.equal(await resizeHandle.getAttribute('role'),'slider');assert.equal(await resizeHandle.getAttribute('aria-valuenow'),'701');
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true,'the selected node is active before pointer interaction with the viewport handle');
  const clickResizeBox=await resizeHandle.boundingBox();await editor.mouse.click(clickResizeBox.x+clickResizeBox.width/2,clickResizeBox.y+clickResizeBox.height/2);
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true,'a direct pointer click on the viewport resize handle does not clear node selection');
  const resizeBox=await resizeHandle.boundingBox();assert.ok(resizeBox,'canvas resize handle is visible');
  const zoom=await editor.locator('.page-canvas').evaluate(el=>Number(getComputedStyle(el).transform.match(/matrix\(([^,]+)/)?.[1]||1));
  await editor.mouse.move(resizeBox.x+resizeBox.width/2,resizeBox.y+resizeBox.height/2);await editor.mouse.down();await editor.mouse.move(resizeBox.x+resizeBox.width/2+80,resizeBox.y+resizeBox.height/2);await editor.mouse.up();
  const draggedWidth=701+Math.round(80/zoom);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),draggedWidth,'drag applies the measured width using the current canvas zoom');
  assert.equal(await resizeHandle.getAttribute('aria-valuenow'),String(draggedWidth));assert.equal(await editor.locator('#canvasWidth').inputValue(),String(draggedWidth));
  await resizeHandle.focus();await editor.keyboard.press('ArrowRight');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-resize')?.getAttribute('aria-valuenow')===String(value),draggedWidth+10);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),draggedWidth+10,'keyboard resize uses ten pixel steps');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-resize[role="slider"]')||false),true,'a keyboard width update keeps focus on its recreated slider');
  await editor.keyboard.press('Shift+ArrowRight');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-resize')?.getAttribute('aria-valuenow')===String(value),draggedWidth+110);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),draggedWidth+110,'the next Shift+arrow continues on the focused slider and uses one hundred pixel steps');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-resize[role="slider"]')||false),true,'the shifted keyboard update also retains width slider focus');
  await editor.keyboard.press('ArrowLeft');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-resize')?.getAttribute('aria-valuenow')===String(value),draggedWidth+100);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),draggedWidth+100,'ArrowLeft changes the width by ten pixels without re-focusing');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-resize[role="slider"]')||false),true,'ArrowLeft retains focus on the recreated width slider');
  await editor.keyboard.press('Shift+ArrowLeft');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-resize')?.getAttribute('aria-valuenow')===String(value),draggedWidth);assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),draggedWidth,'Shift+ArrowLeft returns to the starting width and retains keyboard operation');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-resize[role="slider"]')||false),true,'Shift+ArrowLeft retains focus on the recreated width slider');
  const widthBeforeCancel=await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),cancelWidthBox=await resizeHandle.boundingBox();await editor.mouse.move(cancelWidthBox.x+cancelWidthBox.width/2,cancelWidthBox.y+cancelWidthBox.height/2);await editor.mouse.down();await editor.mouse.move(cancelWidthBox.x+cancelWidthBox.width/2-60,cancelWidthBox.y+cancelWidthBox.height/2);assert.notEqual(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),widthBeforeCancel,'pointer drag previews a new width before cancellation');await resizeHandle.focus();await editor.keyboard.press('Escape');assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),widthBeforeCancel,'Escape cancels the active width drag and restores its starting viewport');await editor.mouse.up();
  await resizeHandle.press('Home');assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),240,'Home reaches the minimum allowed width');await resizeHandle.press('End');assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),2560,'End reaches the maximum allowed width');
  const heightResizeHandle=editor.locator('.canvas-viewport-height-resize');assert.equal(await heightResizeHandle.getAttribute('role'),'slider');assert.equal(await heightResizeHandle.getAttribute('aria-valuenow'),'900');
  const heightResizeBox=await heightResizeHandle.boundingBox();assert.ok(heightResizeBox,'canvas height resize handle is visible');const heightBefore=900,heightZoom=await editor.locator('.page-canvas').evaluate(el=>Number(getComputedStyle(el).transform.match(/matrix\(([^,]+)/)?.[1]||1)),heightDelta=Math.round(70/heightZoom);
  await editor.mouse.move(heightResizeBox.x+heightResizeBox.width/2,heightResizeBox.y+heightResizeBox.height/2);await editor.mouse.down();await editor.mouse.move(heightResizeBox.x+heightResizeBox.width/2,heightResizeBox.y+heightResizeBox.height/2+70);await editor.mouse.up();
  assert.equal(await editor.locator('#canvasHeight').inputValue(),String(heightBefore+heightDelta));assert.equal(await heightResizeHandle.getAttribute('aria-valuenow'),String(heightBefore+heightDelta));
  await heightResizeHandle.focus();await editor.keyboard.press('ArrowDown');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-height-resize')?.getAttribute('aria-valuenow')===String(value),heightBefore+heightDelta+10);assert.equal(await editor.locator('#canvasHeight').inputValue(),String(heightBefore+heightDelta+10),'keyboard height resize uses ten pixel steps');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-height-resize[role="slider"]')||false),true,'a keyboard height update keeps focus on its recreated slider');
  await editor.keyboard.press('Shift+ArrowDown');await editor.waitForFunction(value=>document.querySelector('.canvas-viewport-height-resize')?.getAttribute('aria-valuenow')===String(value),heightBefore+heightDelta+110);assert.equal(await editor.locator('#canvasHeight').inputValue(),String(heightBefore+heightDelta+110),'the next Shift+arrow continues on the focused height slider and uses one hundred pixel steps');
  assert.equal(await editor.evaluate(()=>document.activeElement?.matches('.canvas-viewport-height-resize[role="slider"]')||false),true,'the shifted keyboard update also retains height slider focus');
  const heightBeforeCancel=await editor.locator('#canvasHeight').inputValue(),cancelHeightBox=await heightResizeHandle.boundingBox();await editor.mouse.move(cancelHeightBox.x+cancelHeightBox.width/2,cancelHeightBox.y+cancelHeightBox.height/2);await editor.mouse.down();await editor.mouse.move(cancelHeightBox.x+cancelHeightBox.width/2,cancelHeightBox.y+cancelHeightBox.height/2+60);assert.notEqual(await editor.locator('#canvasHeight').inputValue(),heightBeforeCancel,'pointer drag previews a new height before cancellation');await heightResizeHandle.focus();await editor.keyboard.press('Escape');assert.equal(await editor.locator('#canvasHeight').inputValue(),heightBeforeCancel,'Escape cancels the active height drag and restores its starting viewport');await editor.mouse.up();
  await heightResizeHandle.press('Home');assert.equal(await editor.locator('#canvasHeight').inputValue(),'240','Home reaches the minimum allowed height');await heightResizeHandle.press('End');assert.equal(await editor.locator('#canvasHeight').inputValue(),'2560','End reaches the maximum allowed height');
  await editor.setViewportSize({width:390,height:844});
  if(await editor.locator('#editorMenu').getAttribute('aria-expanded')==='true')await editor.locator('#editorMenu').click();
  if(await editor.locator('#openInspector').getAttribute('aria-expanded')==='true')await editor.locator('#openInspector').click();
  const canvas=editor.locator('#canvas');await canvas.evaluate(el=>{el.scrollTop=Math.max(0,el.scrollHeight-el.clientHeight)});
  const widthBeforeVisibleResize=await resizeHandle.evaluate(el=>{el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});el.focus({preventScroll:true});const canvas=document.querySelector('#canvas'),rect=el.getBoundingClientRect(),box=canvas.getBoundingClientRect();return {scrollTop:canvas.scrollTop,top:rect.top,bottom:rect.bottom,viewportTop:box.top,viewportBottom:box.bottom,activeTag:document.activeElement.tagName,targetFocused:el===document.activeElement,canvasInert:!!el.closest('[inert]')}});
  assert.ok(widthBeforeVisibleResize.scrollTop>0,'the narrow physical viewport fixture starts from a scrolled canvas position');
  assert.ok(widthBeforeVisibleResize.targetFocused&&!widthBeforeVisibleResize.canvasInert&&widthBeforeVisibleResize.top>=widthBeforeVisibleResize.viewportTop&&widthBeforeVisibleResize.bottom<=widthBeforeVisibleResize.viewportBottom,`the focused width slider is visible before resizing: ${JSON.stringify(widthBeforeVisibleResize)}`);
  const visibleWidth=Number(await resizeHandle.getAttribute('aria-valuenow'));await editor.keyboard.press('ArrowLeft');await editor.waitForTimeout(100);
  assert.equal(await resizeHandle.getAttribute('aria-valuenow'),String(visibleWidth-10),`keyboard width resize continues from visible focus at a narrow viewport (active=${await editor.evaluate(()=>document.activeElement?.className||document.activeElement?.tagName)})`);
  const widthAfterVisibleResize=await editor.evaluate(()=>{const canvas=document.querySelector('#canvas'),rect=document.activeElement.getBoundingClientRect(),box=canvas.getBoundingClientRect();return {scrollTop:canvas.scrollTop,top:rect.top,bottom:rect.bottom,viewportTop:box.top,viewportBottom:box.bottom}});
  assert.ok(widthAfterVisibleResize.scrollTop>0,'keyboard resize does not jump the canvas scroll back to its origin');
  assert.ok(widthAfterVisibleResize.top>=widthAfterVisibleResize.viewportTop&&widthAfterVisibleResize.bottom<=widthAfterVisibleResize.viewportBottom,'the focused width slider remains visible after keyboard resize');
  await heightResizeHandle.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));await heightResizeHandle.focus();
  const visibleHeight=Number(await heightResizeHandle.getAttribute('aria-valuenow'));await editor.keyboard.press('ArrowUp');await editor.waitForTimeout(100);
  assert.equal(await heightResizeHandle.getAttribute('aria-valuenow'),String(visibleHeight-10),`keyboard height resize continues from visible focus at a narrow viewport (active=${await editor.evaluate(()=>document.activeElement?.className||document.activeElement?.tagName)})`);
  const heightAfterVisibleResize=await editor.evaluate(()=>{const canvas=document.querySelector('#canvas'),rect=document.activeElement.getBoundingClientRect(),box=canvas.getBoundingClientRect();return {top:rect.top,bottom:rect.bottom,viewportTop:box.top,viewportBottom:box.bottom}});
  assert.ok(heightAfterVisibleResize.top>=heightAfterVisibleResize.viewportTop&&heightAfterVisibleResize.bottom<=heightAfterVisibleResize.viewportBottom,'the focused height slider remains visible after keyboard resize');
  assert.equal(await canvasNode(children[0]).evaluate(el=>el.classList.contains('selected')),true,'viewport visibility recovery preserves selection');
  await editor.setViewportSize({width:1280,height:720});
  if(await editor.locator('#openInspector').getAttribute('aria-expanded')==='false')await editor.locator('#openInspector').click();
  assert.equal(posts.length,0,'custom viewport, height and presets are view-only');
  await publicPage.goto(base+'/p/test?preview=1&width=700');
  await publicPage.locator('iframe.preview-viewport').contentFrame().locator('#content-canvas .visual-editor-node').first().waitFor();
  assert.equal(await publicPage.locator('iframe.preview-viewport').evaluate(el=>el.contentWindow.innerWidth),700);
  assert.equal(await publicPage.locator('[data-preview-device="mobile"]').getAttribute('aria-pressed'),'true');
  await publicPage.locator('#previewWidth').fill('901');await publicPage.locator('.preview-width-form button').click();
  await publicPage.locator('iframe.preview-viewport').contentFrame().locator('#content-canvas .visual-editor-node').first().waitFor();
  assert.equal(await publicPage.locator('iframe.preview-viewport').evaluate(el=>el.contentWindow.innerWidth),901);
  assert.equal(await publicPage.locator('[data-preview-device="desktop"]').getAttribute('aria-pressed'),'true');
  const textRoles=editor.locator('.inspector-group-title').filter({hasText:'Szövegstílusok'});if(await textRoles.getAttribute('aria-expanded')==='false')await textRoles.click();
  const typographyPreset=editor.locator('.typography-role').first();
  assert.equal(await typographyPreset.getAttribute('data-property-command'),'responsive.set');
  assert.ok(JSON.parse(await typographyPreset.getAttribute('data-property-keys')).length>1,'typography presets declare all changed responsive keys');
  await select(layoutId);
  const recipes=editor.locator('.inspector-group-title').filter({hasText:'Elrendezési minták'});assert.equal(await recipes.getAttribute('aria-expanded'),'false');await recipes.click();
  await editor.getByRole('button',{name:'Két egyenlő oszlop elrendezésminta',exact:true}).click();
  assert.equal(posts.length,0,'choosing a recipe is not an implicit server save');
  await save(false);assert.equal(posts.at(-1).publish,false);
  assert.equal(published.pages[pageId].nodes[layoutId].metadata?.layoutVersion,undefined);
  await publicPage.goto(base+'/p/test');assert.equal(await publicNode(layoutId).getAttribute('class'),'visual-editor-node visual-card');
  await editor.reload();await select(layoutId);assert.equal(await canvasNode(layoutId).evaluate(el=>getComputedStyle(el).display),'grid');
  await openGroup('Elrendezési minták');
  // All recipes use the real Inspector, actual public renderer and computed child geometry.
  for(const preset of LAYOUT_PRESETS){
    await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
    const presetButton=editor.getByRole('button',{name:preset.label+' elrendezésminta',exact:true});
    assert.equal(await presetButton.getAttribute('data-inspector-command'),'layout.preset.apply');
    assert.ok(JSON.parse(await presetButton.getAttribute('data-inspector-keys')).includes('metadata.layoutPresetId'));
    assert.equal(await presetButton.getAttribute('data-inspector-preset-id'),preset.id);
    await presetButton.click();
    const autoPlacement=editor.locator('.layout-auto');
    assert.equal(await autoPlacement.getAttribute('data-inspector-command'),'layout.children.auto');
    assert.ok(JSON.parse(await autoPlacement.getAttribute('data-inspector-keys')).includes('children.responsive.gridColumn'));
    await save(true);
    for(const [device,width] of [['desktop',1366],['tablet',768],['mobile',390]]){
      await editor.locator(`.canvas-device-btn[data-device="${device}"]`).click();
      await publicPage.setViewportSize({width,height:900});await publicPage.goto(base+'/p/test');await publicNode(layoutId).waitFor();
      assert.deepEqual(await publicNode(layoutId).evaluate(metrics),await canvasNode(layoutId).evaluate(metrics),`${preset.id}/${device} computed layout`);
      for(const id of children){
        const actual=await publicNode(id).evaluate(geometry),expected=await canvasNode(id).evaluate(geometry);
        for(const key of ['left','top','width'])assert.ok(Math.abs(actual[key]-expected[key])<1,`${preset.id}/${device}/${key}: ${actual[key]} != ${expected[key]}`);
        assert.equal(await publicNode(id).textContent(),draft.pages[pageId].nodes[id].props.text);
      }
      assert.equal(await publicNode(legacyId).getAttribute('class'),'visual-editor-node visual-card','unrelated legacy layout retains its renderer');
    }
  }
  // Switching display on a generic container also switches the relevant fields.
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  await openGroup('Elrendezés');
  const display=editor.locator('[data-property-id="layout.display"]');await assertPropertyRoute(display,'display');
  await display.locator('select').selectOption('grid');
  assert.equal(await editor.locator('[data-property-id="grid.columns"]').count(),1);
  assert.equal(await editor.locator('[data-property-id="flex.direction"]').count(),0);
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  await editor.getByRole('button',{name:'Két egyenlő oszlop elrendezésminta',exact:true}).click();
  await openGroup('Grid');
  const columns=editor.locator('[data-property-id="grid.columns"]');
  await assertPropertyRoute(columns,'gridTemplateColumns');
  await columns.locator('select').selectOption('repeat(3, minmax(0, 1fr))');
  assert.equal((await canvasNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(' ').length,3);
  await columns.locator('xpath=following-sibling::button[1]').click();
  assert.equal((await canvasNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(' ').length,2,'reset inherits desktop/tablet columns');
  await editor.locator('#undo').click();assert.equal((await canvasNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(' ').length,3);
  await editor.locator('#redo').click();assert.equal((await canvasNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(' ').length,2);
  const canvasRows=()=>canvasNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateRows);
  const publicRows=()=>publicNode(layoutId).evaluate(el=>getComputedStyle(el).gridTemplateRows);
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  const canvasDesktopRows=await canvasRows(),desktopModelRows=draft.pages[pageId].nodes[layoutId].responsive?.desktop?.gridTemplateRows;
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  const rows=editor.locator('[data-property-id="grid.rows"]');await assertPropertyRoute(rows,'gridTemplateRows');
  const publishedMobileRows=await publicRows();
  await rows.locator('select').selectOption('repeat(3, minmax(0, 1fr))');
  assert.equal((await canvasRows()).split(' ').length,3,'mobile Grid row sizing updates the Canvas');
  await save(false);assert.equal(posts.at(-1).publish,false,'mobile Grid rows Save remains draft-only');
  assert.equal(await publicRows(),publishedMobileRows,'draft Save leaves the published mobile Grid rows unchanged');
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(layoutId);await openGroup('Grid');
  assert.equal((await canvasRows()).split(' ').length,3,'mobile Grid rows survive a draft reload');
  await save(true);assert.equal(posts.at(-1).publish,true,'mobile Grid rows require a separate Publish');
  await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal((await publicRows()).split(' ').length,3,'public mobile Grid rows match the published Canvas');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:1366,height:900});await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await canvasRows(),canvasDesktopRows,'mobile Grid rows do not replace desktop Canvas row sizing');
  assert.equal(draft.pages[pageId].nodes[layoutId].responsive?.desktop?.gridTemplateRows,desktopModelRows,'mobile Grid row edit does not write into the desktop Page Model override');
  assert.notEqual((await publicRows()).split(' ').length,3,'public desktop does not receive the mobile three-row override');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  await openGroup('Elrendezési minták');
  await editor.getByRole('button',{name:'Két egyenlő oszlop elrendezésminta',exact:true}).click();
  await select(children[0]);await openGroup('Grid-gyermek');
  assert.equal(await editor.locator('[data-property-id="flex.grow"]').count(),0);
  const childColumn=editor.locator('[data-property-id="grid.column"]');await assertPropertyRoute(childColumn,'gridColumn');
  await childColumn.locator('select').selectOption('2');
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  await openGroup('Szülő és elhelyezés');assert.equal(await editor.locator('.layout-warning').isVisible(),true);
  await editor.getByRole('button',{name:/Szülő: Bemutatkozó/}).click();
  await openGroup('Elrendezési minták');await editor.getByRole('button',{name:'Gyermekek automatikus elhelyezése',exact:true}).click();
  assert.equal(await canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart),'auto');
  await editor.locator('#undo').click();assert.equal(await canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart),'2');
  await editor.locator('#redo').click();assert.equal(await canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart),'auto');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();assert.equal(await canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart),'2');
  await editor.getByRole('button',{name:'Tördelődő gombsor elrendezésminta',exact:true}).click();await openGroup('Flex');
  const gap=editor.locator('[data-property-id="flex.gap"]');await assertPropertyRoute(gap,'gap');await gap.locator('input[type="number"]').fill('32');await gap.locator('input').press('Tab');
  assert.deepEqual(await canvasNode(layoutId).evaluate(el=>{const css=getComputedStyle(el);return [css.rowGap,css.columnGap]}),['32px','32px'],'gap remains editable after choosing a recipe');
  await editor.screenshot({path:'/tmp/creator-ux-p0-layout-desktop.png'});
  await editor.setViewportSize({width:390,height:800});await editor.locator('.canvas-device-btn[data-device="mobile"]').evaluate(el=>el.click());await select(layoutId);await openGroup('Elrendezési minták');
  const target=editor.getByRole('button',{name:'Három kártya elrendezésminta',exact:true});assert.ok((await target.boundingBox()).height>=44);await target.click();
  await select(children[0]);await openGroup('Grid-gyermek');
  const mobileColumn=editor.locator('[data-property-id="grid.column"]');await assertPropertyRoute(mobileColumn,'gridColumn');
  const canvasColumn=()=>canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart);
  const publicColumn=()=>publicNode(children[0]).evaluate(el=>getComputedStyle(el).gridColumnStart);
  const publishedMobileColumn=await publicColumn();
  await mobileColumn.locator('select').selectOption('3');
  assert.equal(await canvasColumn(),'3','mobile Grid placement is a local Inspector override');
  await save(false);
  assert.equal(posts.at(-1).publish,false,'mobile Grid placement Save stays draft-only');
  assert.equal(await publicColumn(),publishedMobileColumn,'draft Save leaves the published mobile Grid placement unchanged');
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(children[0]);await openGroup('Grid-gyermek');
  assert.equal(await canvasColumn(),'3','mobile Grid placement survives a draft reload');
  await save(true);
  assert.equal(posts.at(-1).publish,true,'mobile Grid placement requires a separate Publish');
  await publicPage.setViewportSize({width:390,height:800});
  await publicPage.reload({waitUntil:'domcontentloaded'});await publicNode(children[0]).waitFor();
  assert.equal(await publicColumn(),'3','published mobile Grid placement matches the Canvas');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:1366,height:900});await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await canvasColumn(),'2','mobile override does not replace the desktop Grid placement');
  assert.equal(await publicColumn(),'2','published desktop Grid placement retains its own value');
  const canvasRow=()=>canvasNode(children[0]).evaluate(el=>getComputedStyle(el).gridRowStart);
  const publicRow=()=>publicNode(children[0]).evaluate(el=>getComputedStyle(el).gridRowStart);
  const desktopRow=await publicRow();
  await editor.locator('.canvas-device-btn[data-device="mobile"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:390,height:800});await publicPage.reload({waitUntil:'domcontentloaded'});
  await select(children[0]);await openGroup('Grid-gyermek');
  const mobileRow=editor.locator('[data-property-id="grid.row"]');await assertPropertyRoute(mobileRow,'gridRow');
  const publishedMobileRow=await publicRow();
  await mobileRow.locator('select').selectOption('4');
  assert.equal(await canvasRow(),'4','mobile Grid row is a local Inspector override');
  await save(false);assert.equal(posts.at(-1).publish,false,'mobile Grid row Save remains draft-only');
  assert.equal(await publicRow(),publishedMobileRow,'draft Save leaves the published mobile Grid row unchanged');
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(children[0]);await openGroup('Grid-gyermek');
  assert.equal(await canvasRow(),'4','mobile Grid row survives a draft reload');
  await save(true);assert.equal(posts.at(-1).publish,true,'mobile Grid row requires a separate Publish');
  await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await publicRow(),'4','the public mobile Grid row matches the published Canvas');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:1366,height:900});await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await canvasRow(),desktopRow,'mobile Grid row does not replace the desktop Grid placement');
  assert.equal(await publicRow(),desktopRow,'public desktop Grid row retains its independent value');
  const canvasBasis=()=>canvasNode(children[0]).evaluate(el=>getComputedStyle(el).flexBasis);
  const publicBasis=()=>publicNode(children[0]).evaluate(el=>getComputedStyle(el).flexBasis);
  const desktopBasis=await publicBasis();
  await editor.locator('.canvas-device-btn[data-device="mobile"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:390,height:800});await publicPage.reload({waitUntil:'domcontentloaded'});
  await select(layoutId);await openGroup('Elrendezési minták');
  await editor.getByRole('button',{name:'Tördelődő gombsor elrendezésminta',exact:true}).click();
  await select(children[0]);await openGroup('Flex-gyermek');
  const mobileBasis=editor.locator('[data-property-id="flex.basis"]');await assertPropertyRoute(mobileBasis,'flexBasis');
  const publishedMobileBasis=await publicBasis();
  await mobileBasis.locator('select:not(.property-token-picker)').selectOption('%');
  await mobileBasis.locator('input[type="number"]').fill('42');
  await mobileBasis.locator('input[type="number"]').press('Tab');
  assert.equal(await canvasBasis(),'42%','mobile Flex basis is a local Inspector override');
  await save(false);assert.equal(posts.at(-1).publish,false,'mobile Flex basis Save remains draft-only');
  assert.equal(await publicBasis(),publishedMobileBasis,'draft Save leaves the published mobile Flex basis unchanged');
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(children[0]);await openGroup('Flex-gyermek');
  assert.equal(await canvasBasis(),'42%','mobile Flex basis survives a draft reload');
  await save(true);assert.equal(posts.at(-1).publish,true,'mobile Flex basis requires a separate Publish');
  await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await publicBasis(),'42%','the public mobile Flex basis matches the published Canvas');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:1366,height:900});await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await canvasBasis(),desktopBasis,'mobile Flex override does not replace the desktop Flex basis');
  assert.equal(await publicBasis(),desktopBasis,'public desktop Flex basis retains its independent value');
  await editor.locator('.canvas-device-btn[data-device="mobile"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:390,height:800});await publicPage.reload({waitUntil:'domcontentloaded'});
  await select(children[0]);await openGroup('Flex-gyermek');
  const mobileBasisField=editor.locator('[data-property-id="flex.basis"]');
  const mobileBasisReset=editor.locator('.property-reset[title^="mobile nézet"][data-property-key="flexBasis"]').filter({hasText:'Öröklés visszaállítása'});
  assert.equal(await mobileBasisReset.count(),1,'mobile Flex basis exposes an explicit inheritance reset');
  assert.equal(await mobileBasisReset.getAttribute('data-property-command'),'responsive.set');
  assert.equal(await mobileBasisReset.getAttribute('data-property-key'),'flexBasis');
  await mobileBasisReset.click();
  assert.equal(await canvasBasis(),desktopBasis,'mobile Flex basis reset inherits the desktop Canvas value');
  assert.equal(await publicBasis(),'42%','mobile Flex basis reset stays unpublished until explicit Publish');
  await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvasBasis(),'42%','Undo restores the published mobile Flex basis override');
  await editor.locator('#redo').evaluate(el=>el.click());assert.equal(await canvasBasis(),desktopBasis,'Redo restores inherited desktop Flex basis');
  await save(false);assert.equal(posts.at(-1).publish,false,'mobile Flex basis reset Save remains draft-only');
  assert.equal(posts.at(-1).document.pages[pageId].nodes[children[0]].responsive.mobile.flexBasis,undefined,'mobile reset removes only the mobile Page Model override');
  assert.equal(posts.at(-1).document.pages[pageId].nodes[children[0]].responsive.desktop.flexBasis,undefined,'mobile reset leaves the independent desktop Page Model value untouched');
  assert.equal(await publicBasis(),'42%','draft reset Save preserves the published mobile Flex basis');
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(children[0]);await openGroup('Flex-gyermek');
  assert.equal(await canvasBasis(),desktopBasis,'mobile reset survives an Editor reload as inherited desktop basis');
  await save(true);assert.equal(posts.at(-1).publish,true,'mobile Flex basis reset requires a separate Publish');
  await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await publicBasis(),desktopBasis,'published mobile reset inherits the desktop public Flex basis');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await publicPage.setViewportSize({width:1366,height:900});await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await canvasBasis(),desktopBasis,'mobile reset preserves the desktop Canvas Flex basis');
  assert.equal(await publicBasis(),desktopBasis,'mobile reset preserves the desktop published Flex basis');
  await editor.screenshot({path:'/tmp/creator-ux-p0-layout-mobile.png'});
  assert.deepEqual(errors,[]);
});

test('visual item order is independently authored for Flex/Grid breakpoints without changing semantic hierarchy',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  execute(model,{type:'element.add',payload:{type:'container',parentId:activePage(model).rootId,name:'Sorrend',style:{width:'300px'}}});
  const parentId=model.selection.primaryId,children=[];
  execute(model,{type:'layout.preset.apply',payload:{nodeId:parentId,presetId:'stack'}});
  execute(model,{type:'responsive.set',payload:{nodeId:parentId,device:'tablet',patch:{display:'grid',gridTemplateColumns:'1fr'}}});
  for(const name of ['Első','Második']){
    execute(model,{type:'element.add',payload:{type:'text',parentId,name,props:{text:name},style:{minHeight:'32px'}}});children.push(model.selection.primaryId);
  }
  let draft=structuredClone(model.document),published=structuredClone(model.document),version=1;
  const posts=[],errors=[],root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(root,'.'+path);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  t.after(async()=>{server.closeAllConnections();await new Promise(done=>server.close(done))});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close()});
  const base=`http://127.0.0.1:${server.address().port}`;
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:1366,height:900}});
  for(const page of [editor,viewer]){page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));}
  const canvas=id=>editor.locator(`.node[data-node-id="${id}"]`),live=id=>viewer.locator(`.visual-editor-node[data-node-id="${id}"]`);
  const field=()=>editor.locator('[data-property-id="flex.order"]'),input=()=>field().locator('input[type="number"]');
  const selectChild=async()=>{
    await canvas(children[1]).evaluate(element=>element.click());
    if(await editor.locator('#rightDock').evaluate(element=>element.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').first().click();
    const heading=field().locator('xpath=ancestor::section[1]').locator('.inspector-group-title');
    if(await heading.getAttribute('aria-expanded')==='false')await heading.click();
  };
  const setOrder=async value=>{await input().fill(value);await input().press('Tab')};
  const order=locator=>locator.evaluate(element=>getComputedStyle(element).order);
  const firstAbove=async nodes=>(await nodes(children[0]).boundingBox()).y<(await nodes(children[1]).boundingBox()).y;
  const semanticChildIds=parent=>parent.evaluate((element,ids)=>[...element.children].filter(child=>ids.includes(child.dataset.nodeId)).map(child=>child.dataset.nodeId),children);
  const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(p=>document.querySelector('#saveStatus')?.textContent?.startsWith(p?'Publikálva':'Mentve'),publish)};
  const activate=async(device,width)=>{
    await editor.locator(`.canvas-device-btn[data-device="${device}"]`).evaluate(element=>element.click());
    assert.equal(await canvas(children[1]).getAttribute('data-device'),device,'viewport switch succeeded');
    await viewer.setViewportSize({width,height:900});await viewer.goto(base+'/p/test');await live(children[1]).waitFor();await selectChild();
  };
  await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');await live(children[1]).waitFor();await selectChild();
  assert.equal(await field().getAttribute('data-property-command'),'responsive.set');assert.equal(await field().getAttribute('data-property-key'),'order');
  assert.equal(await input().inputValue(),'0');assert.equal(await firstAbove(canvas),true);assert.equal(await firstAbove(live),true);
  await setOrder('-1');assert.equal(await order(canvas(children[1])),'-1');assert.equal(await firstAbove(canvas),false,'Flex moves the second item visually before the first');
  assert.equal(await firstAbove(live),true,'draft visual order does not change published view');
  await activate('tablet',768);assert.equal(await field().locator('.responsive-origin').getAttribute('data-kind'),'inherited');
  assert.equal(await canvas(parentId).evaluate(el=>getComputedStyle(el).display),'grid');
  await setOrder('1');assert.equal(await firstAbove(canvas),true,'tablet Grid independently orders the second item after the first');
  await setOrder('1.5');assert.equal(await input().getAttribute('aria-invalid'),'true');assert.equal(await order(canvas(children[1])),'1','fractional order does not mutate Page Model or Canvas');
  await editor.locator('.canvas-device-btn[data-device="mobile"]').evaluate(element=>element.click());
  assert.equal(await canvas(children[1]).getAttribute('data-device'),'tablet','invalid order blocks switching view until corrected');
  await editor.locator('#save').evaluate(element=>element.click());assert.equal(posts.length,0,'invalid order blocks draft Save');
  await setOrder('1');assert.equal(await input().getAttribute('aria-invalid'),'false');
  await activate('mobile',390);assert.equal(await field().locator('.responsive-origin').getAttribute('data-kind'),'inherited');assert.equal(await field().locator('.responsive-origin').getAttribute('data-source'),'tablet');assert.equal(await input().inputValue(),'1');
  await setOrder('-2');assert.equal(await firstAbove(canvas),false);assert.equal(posts.length,0);
  assert.deepEqual(await semanticChildIds(canvas(parentId)),children,'responsive order is purely visual; the semantic Canvas hierarchy is unchanged');
  await save(false);assert.equal(posts.at(-1).publish,false);
  assert.deepEqual(draft.pages[pageId].nodes[parentId].children,children);
  assert.deepEqual(Object.fromEntries(['desktop','tablet','mobile'].map(device=>[device,draft.pages[pageId].nodes[children[1]].responsive[device].order])),{desktop:'-1',tablet:'1',mobile:'-2'});
  assert.equal(await firstAbove(live),true,'Save keeps the previous published geometry');
  await editor.reload({waitUntil:'domcontentloaded'});await selectChild();await activate('mobile',390);assert.equal(await input().inputValue(),'-2');
  await save(true);assert.equal(posts.at(-1).publish,true);
  for(const [device,width,expected,first] of [['desktop',1366,'-1',false],['tablet',768,'1',true],['mobile',390,'-2',false]]){
    await activate(device,width);assert.equal(await order(canvas(children[1])),expected);assert.equal(await order(live(children[1])),expected);assert.equal(await firstAbove(canvas),first);assert.equal(await firstAbove(live),first);assert.deepEqual(await semanticChildIds(live(parentId)),children,'public reading and focus order remain semantic');
  }
  const reset=editor.locator('.property-reset[data-property-key="order"]');await reset.click();assert.equal(await input().inputValue(),'1');assert.equal(await firstAbove(canvas),true);assert.equal(await firstAbove(live),false);
  await editor.locator('#undo').click();assert.equal(await order(canvas(children[1])),'-2');
  await editor.locator('#redo').click();assert.equal(await order(canvas(children[1])),'1');
  await save(false);assert.equal(posts.at(-1).document.pages[pageId].nodes[children[1]].responsive.mobile.order,undefined);assert.equal(await order(live(children[1])),'-2');
  await save(true);await activate('mobile',390);assert.equal(await order(live(children[1])),'1');assert.equal(await firstAbove(live),true);
  assert.deepEqual(errors,[]);
});

test('expanded nested Grid recipes and spans preserve validated Save, Publish and responsive geometry',async t=>{
  const {validateInspectorStyleContract}=await import('../../public/editor-v2/core/inspector-style-contract.js');
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  const add=payload=>{execute(model,{type:'element.add',payload});return model.selection.primaryId};
  const outer=add({type:'grid',parentId:activePage(model).rootId,name:'Modulrács',style:{width:'320px',padding:'8px'}});
  const nested=add({type:'container',parentId:outer,name:'Belső rács',style:{width:'100%',minWidth:'0',padding:'4px'}});
  const children=['Kép','Videó','Tartalom'].map(text=>add({type:'text',parentId:nested,props:{text},style:{minWidth:'0',fontSize:'12px'}}));
  const sibling=add({type:'text',parentId:outer,props:{text:'Másik elem'},style:{minWidth:'0',fontSize:'12px'}});
  execute(model,{type:'responsive.set',payload:{nodeId:outer,device:'tablet',patch:{rowGap:'20px',columnGap:'12px',padding:'8px'}}});
  let draft=structuredClone(model.document),published=structuredClone(model.document),version=1;
  const requests=[],invalid=[];
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body),nodes=request.document.pages[pageId].nodes;
      for(const node of Object.values(nodes))if(!validateInspectorStyleContract(node)){invalid.push(node.id);return json({ok:false,error:'Invalid authored style'},422)}
      requests.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(root,'.'+path);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage();
  const errors=[];editor.on('pageerror',error=>errors.push(error.message));live.on('pageerror',error=>errors.push(error.message));
  const node=(page,id)=>page.locator(`${page===editor?'.node':'.visual-editor-node'}[data-node-id="${id}"]`);
  const select=async id=>{await node(editor,id).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click()};
  const device=async value=>editor.locator(`.canvas-device-btn[data-device="${value}"]`).click();
  const open=async title=>{const el=editor.locator('.inspector-group-title').filter({has:editor.getByText(title,{exact:true})});if(await el.getAttribute('aria-expanded')==='false')await el.click()};
  const field=id=>editor.locator(`[data-property-id="${id}"]`).locator('select:not(.property-token-picker)');
  const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(value=>document.querySelector('#saveStatus').textContent.startsWith(value?'Publikálva':'Mentve'),publish)};
  const recipe=async label=>{await open('Elrendezési minták');await editor.getByRole('button',{name:label+' elrendezésminta',exact:true}).click()};
  const css=el=>{const cs=getComputedStyle(el);return [cs.display,cs.gridTemplateColumns,cs.gridColumnStart,cs.gridColumnEnd,cs.gridRowStart,cs.gridRowEnd,cs.columnGap]};
  const geometry=el=>{const rect=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return [rect.width,rect.x-parent.x,rect.y-parent.y]};
  await editor.goto(base+'/editor-v2/index.html');await select(outer);await recipe('12-es modulrács');
  await select(nested);await recipe('Önmagát méretező kártyarács');await open('Grid');
  await field('grid.column').selectOption('auto / span 6');await field('grid.row').selectOption('auto / span 2');
  await device('mobile');await open('Elrendezési minták');
  await editor.locator('.layout-warning').waitFor({state:'visible'});
  assert.match(await editor.locator('.layout-warning').textContent(),/oszlop/);
  await open('Grid');await field('grid.column').selectOption('auto / span 4');
  assert.equal(await editor.locator('.layout-warning').count(),0,'known 4-track layout no longer warns at span 4');
  await device('tablet');await field('grid.column').selectOption('auto / span 4');
  await editor.locator('#undo').click();assert.equal(await field('grid.column').inputValue(),'auto / span 6','undo restores inherited desktop span');
  await editor.locator('#redo').click();assert.equal(await field('grid.column').inputValue(),'auto / span 4');
  const original=JSON.stringify(published);await save(false);
  assert.equal(requests.length,1);assert.equal(requests[0].publish,false);assert.equal(JSON.stringify(published),original);
  assert.deepEqual(invalid,[],'Save validated the authored style contract after recipe replaced prior gap edits');
  const outerDraft=draft.pages[pageId].nodes[outer],nestedDraft=draft.pages[pageId].nodes[nested];
  assert.equal(outerDraft.responsive.tablet.rowGap,undefined);assert.equal(outerDraft.responsive.tablet.columnGap,undefined);
  assert.deepEqual(outerDraft.metadata.inspectorStyleContract.fields,['tablet:padding']);
  assert.deepEqual(['desktop','tablet','mobile'].map(view=>nestedDraft.responsive[view].gridColumn),['auto / span 6','auto / span 4','auto / span 4']);
  assert.deepEqual(nestedDraft.children,children);
  await editor.reload();await device('mobile');await select(nested);await open('Grid');assert.equal(await field('grid.column').inputValue(),'auto / span 4');
  await save(true);assert.equal(requests.at(-1).publish,true);
  for(const [view,width,count] of [['desktop',1366,12],['tablet',768,8],['mobile',390,4]]){
    await device(view);await live.setViewportSize({width,height:900});await live.goto(base+'/p/test');await node(live,nested).waitFor();
    assert.equal((await node(editor,outer).evaluate(css))[1].split(' ').length,count,`${view}: explicit modular tracks`);
    for(const id of [outer,nested,sibling,...children]){
      assert.deepEqual(await node(live,id).evaluate(css),await node(editor,id).evaluate(css),`${view}/${id}: CSS`);
      const expected=await node(editor,id).evaluate(geometry),actual=await node(live,id).evaluate(geometry);
      // Outer margins differ in the editor shell; nested geometry is relative to the same parent.
      if(id!==outer)for(let i=0;i<actual.length;i++)assert.ok(Math.abs(expected[i]-actual[i])<1,`${view}/${id}/${i}: ${expected[i]} != ${actual[i]}`);
    }
  }
  assert.deepEqual(errors,[]);
});

test('native scroll snap, grid flow, logical spacing and per-side border styles survive Editor Save and separate Publish',{timeout:150000},async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  const add=payload=>{execute(model,{type:'element.add',payload});return model.selection.primaryId};
  const container=add({type:'grid',parentId:activePage(model).rootId,name:'Scrollable cards',style:{display:'grid',gridTemplateRows:'auto',width:'300px',height:'180px',padding:'8px',gap:'8px'}});
  const children=['First card with a long paragraph and unbroken word antidisestablishmentarianism that remains available for full editing even when only two lines are visible. This is the complete card text.','Second card','Third card'].map(text=>add({type:'text',parentId:container,authored:true,props:{text},style:{width:'240px',height:'100px',borderStyle:'solid',borderWidth:'1px',padding:'4px'}}));
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const emptyEditorPreferences=()=>({
    version:1,paletteFavoriteTypes:[],templateFavoriteIds:[],recentTemplateIds:[],workspace:null,
    layerTreeByPage:{},canvasAlignment:null,customDevicePresets:[],
    revisions:{paletteFavoriteTypes:0,templateFavoriteIds:0,recentTemplateIds:0,workspace:0,layerTreeByPage:0,canvasAlignment:0,customDevicePresets:0}
  });
  let sessionUserId='layout-user';const editorPreferencesByUser=new Map();
  const preferencesFor=userId=>{if(!editorPreferencesByUser.has(userId))editorPreferencesByUser.set(userId,emptyEditorPreferences());return editorPreferencesByUser.get(userId)};
  const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:sessionUserId,role:'editor'}}});
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:sessionUserId,page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{ownerUserId:sessionUserId,pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(u.pathname==='/api/admin/editor/preferences'){
      if(req.method==='GET')return json({ok:true,data:{...structuredClone(preferencesFor(sessionUserId)),ownerUserId:sessionUserId}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);
      if(request.ownerUserId!==sessionUserId)return json({ok:false,error:{code:'PREFERENCES_OWNER_CHANGED'}});
      const editorPreferences=preferencesFor(sessionUserId);
      const fields=Object.keys(request).filter(key=>key!=='ownerUserId'&&key!=='baseRevisions');
      if(!request.baseRevisions||fields.some(field=>request.baseRevisions[field]!==editorPreferences.revisions[field]))return json({ok:false,error:{code:'PREFERENCES_CONFLICT'}});
      for(const field of fields){editorPreferences[field]=structuredClone(request[field]);editorPreferences.revisions[field]++}
      return json({ok:true,data:{...structuredClone(editorPreferences),ownerUserId:'layout-user'}});
    }
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
    if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const path=u.pathname==='/p/test'?'/visual-page.html':u.pathname,file=resolve(publicDir,'.'+path);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();if(server.listening)await new Promise(done=>server.close(done))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:900}});
  editor.on('pageerror',error=>errors.push(error.message));live.on('pageerror',error=>errors.push(error.message));
  const select=async id=>{await editor.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').first().click()};
  const field=id=>editor.locator('[data-property-id="'+id+'"]');
  const change=async(id,value)=>{
    const f=field(id),title=f.locator('xpath=ancestor::section[contains(@class, "inspector-group")][1]').locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    if(value.startsWith('#')){const hex=f.locator('.typed-color-controls input[type="text"]');await hex.fill(value);await hex.press('Tab');assert.equal(await hex.inputValue(),value)}
    else{await f.locator('select:not(.property-token-picker)').selectOption(value);assert.equal(await f.locator('select:not(.property-token-picker)').inputValue(),value)}
  };
  const setDimension=async(id,value)=>{
    const f=field(id),title=f.locator('xpath=ancestor::section[contains(@class, "inspector-group")][1]').locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    const number=f.locator('.dimension-controls input[type="number"]');await number.fill(String(value));await number.press('Tab');
    assert.equal(await number.inputValue(),String(value));
  };
  const canvas=id=>editor.locator('.node[data-node-id="'+id+'"]'),publicNode=id=>live.locator('.visual-editor-node[data-node-id="'+id+'"]');
  const css=async(locator,keys)=>locator.evaluate((el,keys)=>Object.fromEntries(keys.map(key=>[key,getComputedStyle(el)[key]])),keys);
  const containerKeys=['gridAutoFlow','overflowX','overflowY','scrollSnapType','scrollPaddingLeft','paddingInlineStart','paddingBlockStart','gridAutoColumns','gridAutoRows','alignContent','justifyItems'];
  const childKeys=['scrollSnapAlign','scrollSnapStop','scrollMarginLeft','wordBreak','hyphens','borderTopWidth','borderBottomWidth','justifySelf','borderTopStyle','borderTopColor','fontVariantNumeric','fontKerning','textDecorationStyle','textDecorationColor','backgroundClip','backgroundOrigin'];
  await editor.goto(base+'/editor-v2/index.html');await live.goto(base+'/p/test');
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  const original=await css(publicNode(container),containerKeys);
  await select(container);
  for(const [id,value] of [['grid.autoFlow','column'],['layout.overflowX','auto'],['layout.overflowY','hidden'],['layout.scrollSnapType','x mandatory'],['layout.scrollPadding','16px'],['spacing.paddingInline','12px'],['spacing.paddingBlock','8px'],['grid.autoColumns','240px'],['grid.autoRows','120px'],['flex.alignContent','center'],['grid.justifyItems','center']])await change(id,value);
  assert.deepEqual(await css(canvas(container),containerKeys),{gridAutoFlow:'column',overflowX:'auto',overflowY:'hidden',scrollSnapType:'x mandatory',scrollPaddingLeft:'16px',paddingInlineStart:'12px',paddingBlockStart:'8px',gridAutoColumns:'240px',gridAutoRows:'120px',alignContent:'center',justifyItems:'center'});
  for(const child of children){await select(child);await change('layout.scrollSnapAlign','start')}
  await select(children[0]);
  for(const [id,value] of [['layout.scrollSnapStop','always'],['layout.scrollMargin','8px'],['typography.wordBreak','break-all'],['typography.hyphens','manual'],['border.topWidth','4px'],['grid.justifySelf','end'],['border.topStyle','dashed'],['border.topColor','#336699'],['typography.fontVariantNumeric','tabular-nums'],['typography.fontKerning','none'],['typography.textDecoration','underline'],['typography.decorationStyle','wavy'],['typography.decorationColor','#992233'],['background.clip','padding-box'],['background.origin','content-box'],['border.bottomWidth','6px']])await change(id,value);
  const childStyle=await css(canvas(children[0]),childKeys);assert.equal(childStyle.borderTopWidth,'4px');assert.equal(childStyle.borderBottomWidth,'6px');assert.equal(childStyle.scrollSnapAlign,'start');assert.equal(childStyle.borderTopStyle,'dashed');assert.equal(childStyle.borderTopColor,'rgb(51, 102, 153)');assert.equal(childStyle.fontVariantNumeric,'tabular-nums');assert.equal(childStyle.textDecorationStyle,'wavy');assert.equal(childStyle.justifySelf,'end');
  await editor.locator('#undo').click();assert.notEqual((await css(canvas(children[0]),childKeys)).borderBottomWidth,'6px');
  await editor.locator('#redo').click();assert.deepEqual(await css(canvas(children[0]),childKeys),childStyle);
  const exactText=model.document.pages[pageId].nodes[children[0]].props.text;
  const textSurface=canvas(children[0]).locator('.plain-text-content-surface');
  const presentationKeys=['whiteSpace','overflowX','textOverflow','webkitLineClamp'];
  const logicalKeys=['direction','paddingInlineStart','paddingRight','marginBlockEnd','fontVariantCaps'];
  const activateTextDevice=async device=>{const button=editor.locator('.canvas-device-btn[data-device="'+device+'"]');if(!await button.evaluate(el=>el.classList.contains('active')))await button.click();await select(children[0])};
  await activateTextDevice('desktop');
  await setDimension('size.width',160);
  for(const [id,value] of [['typography.direction','rtl'],['spacing.paddingInlineStart','24px'],['spacing.marginBlockEnd','8px'],['typography.fontVariantCaps','small-caps']])await change(id,value);
  assert.deepEqual(await css(canvas(children[0]),logicalKeys),{direction:'rtl',paddingInlineStart:'24px',paddingRight:'24px',marginBlockEnd:'8px',fontVariantCaps:'small-caps'});
  const textOverflowHelp='A Clip és az Ellipsis egysoros megjelenítést kényszerít (nowrap), ha nincs többsoros sorkorlát.';
  const lineClampHelp='Az 1 sor egysoros levágást, a 2 vagy több sor normál tördelésű többsoros korlátot jelent; a sorkorlát elsőbbséget élvez.';
  const whiteSpaceHelp='A sortörést az aktív egysoros levágás vagy a sorkorlát felülírja.';
  const help=async id=>{const f=field(id),info=f.locator('.property-info-toggle');await info.click();return f.locator('.property-help').textContent()};
  assert.ok((await help('typography.whiteSpace')).includes(whiteSpaceHelp),'Inspector explains that active truncation or clamp overrides whitespace wrapping');
  assert.ok((await help('typography.textOverflow')).includes(textOverflowHelp),'Inspector explains that clip and ellipsis force one line unless a multiline clamp is active');
  assert.ok((await help('typography.lineClamp')).includes(lineClampHelp),'Inspector explains that multiline clamp takes priority');
  const assertPresentation=async(expected,label)=>{
    const actual=await css(textSurface,presentationKeys);
    for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,`${label}: Canvas ${key}`);
    assert.equal(await textSurface.textContent(),exactText,`${label}: full source text stays in the Canvas DOM`);
  };
  await change('typography.lineClamp','none');
  await change('typography.whiteSpace','normal');
  await assertPresentation({whiteSpace:'normal',overflowX:'visible',textOverflow:'clip'},'desktop normal wrapping');
  await activateTextDevice('tablet');await change('typography.lineClamp','none');await change('typography.textOverflow','clip');
  await assertPresentation({whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'clip'},'tablet clip');
  await activateTextDevice('mobile');await change('typography.lineClamp','none');await change('typography.textOverflow','ellipsis');
  await assertPresentation({whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'ellipsis'},'mobile ellipsis');
  await activateTextDevice('desktop');await change('typography.textOverflow','ellipsis');await change('typography.lineClamp','2');
  await assertPresentation({whiteSpace:'normal',overflowX:'hidden',webkitLineClamp:'2'},'desktop two-line clamp takes priority over ellipsis');
  assert.equal(await textSurface.textContent(),exactText);
  await canvas(children[0]).locator('.canvas-edit-text').evaluate(el=>el.click());
  const editable=canvas(children[0]).locator('.plain-text-inline-surface');await editable.waitFor();
  assert.equal(await editable.textContent(),exactText);assert.notEqual((await css(editable,presentationKeys)).webkitLineClamp,'2','full content remains editable');
  await select(container);assert.deepEqual(await css(textSurface,presentationKeys),{whiteSpace:'normal',overflowX:'hidden',textOverflow:'clip',webkitLineClamp:'2'});
  await activateTextDevice('mobile');
  const logicalSizeKeys=['writingMode','inlineSize','blockSize','width','height','minBlockSize','maxBlockSize'];
  await select(children[1]);await change('typography.writingMode','vertical-rl');
  for(const [id,value] of [['size.inlineSize',110],['size.blockSize',140],['size.minBlockSize',80],['size.maxBlockSize',200]])await setDimension(id,value);
  assert.deepEqual(await css(canvas(children[1]),logicalSizeKeys),{writingMode:'vertical-rl',inlineSize:'110px',blockSize:'140px',width:'140px',height:'110px',minBlockSize:'80px',maxBlockSize:'200px'});
  const resize=canvas(children[1]).locator('.canvas-resize-handle');await resize.press('ArrowRight');
  const resized=await css(canvas(children[1]),logicalSizeKeys);assert.equal(resized.blockSize,'141px');assert.equal(resized.inlineSize,'110px');
  await editor.locator('#undo').click();assert.equal((await css(canvas(children[1]),logicalSizeKeys)).blockSize,'140px');
  await editor.locator('#redo').click();assert.deepEqual(await css(canvas(children[1]),logicalSizeKeys),resized);
  // New logical scroll longhands and text outline controls are authored
  // through the Inspector and survive the same draft/public lifecycle.
  const outlineKeys=['webkitTextStrokeWidth','webkitTextStrokeColor','paintOrder','textOrientation','scrollMarginBlockStart'];
  await select(children[1]);
  for(const [id,value] of [['typography.strokeWidth','2px'],['typography.strokeColor','#ef4444'],['typography.paintOrder','stroke fill'],['typography.textOrientation','upright'],['layout.scrollMarginBlockStart','24px']])await change(id,value);
  const expectedOutline={webkitTextStrokeWidth:'2px',webkitTextStrokeColor:'rgb(239, 68, 68)',paintOrder:'stroke',textOrientation:'upright',scrollMarginBlockStart:'24px'};
  assert.deepEqual(await css(canvas(children[1]),outlineKeys),expectedOutline);
  await select(container);await change('layout.scrollPaddingBlockStart','48px');
  assert.equal((await css(canvas(container),['scrollPaddingBlockStart'])).scrollPaddingBlockStart,'48px');
  assert.equal(posts.length,0,'logical geometry and outline remain local edits until Save');


  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);assert.equal(draft.pages[pageId].nodes[container].responsive.mobile.scrollSnapType,'x mandatory');assert.equal(draft.pages[pageId].nodes[children[1]].responsive.mobile.blockSize,'141px');assert.equal(draft.pages[pageId].nodes[children[1]].style.width,'240px');
  await live.reload();assert.deepEqual(await css(publicNode(container),containerKeys),original);
  await editor.reload();await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await select(container);
  assert.deepEqual(await css(canvas(container),containerKeys),{gridAutoFlow:'column',overflowX:'auto',overflowY:'hidden',scrollSnapType:'x mandatory',scrollPaddingLeft:'16px',paddingInlineStart:'12px',paddingBlockStart:'8px',gridAutoColumns:'240px',gridAutoRows:'120px',alignContent:'center',justifyItems:'center'});
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  await live.reload();
  assert.deepEqual(await css(publicNode(container),containerKeys),await css(canvas(container),containerKeys));assert.deepEqual(await css(publicNode(children[0]),childKeys),childStyle);
  assert.deepEqual(await css(publicNode(children[0]),logicalKeys),await css(canvas(children[0]),logicalKeys));
  assert.deepEqual(await css(publicNode(children[0]),presentationKeys),await css(textSurface,presentationKeys));
  assert.equal(await publicNode(children[0]).textContent(),exactText);
  assert.equal(published.pages[pageId].nodes[children[0]].responsive.mobile.textOverflow,'ellipsis','Publish preserves the mobile Inspector choice');
  assert.equal(published.pages[pageId].nodes[children[0]].responsive.tablet.textOverflow,'clip','Publish preserves the tablet Inspector choice');
  assert.equal(published.pages[pageId].nodes[children[0]].responsive.desktop.lineClamp,'2','Publish preserves the desktop clamp priority');
  assert.equal(await live.evaluate(()=>window.innerWidth),390,'the published viewer starts at the mobile viewport');
  const activateLiveWidth=async width=>{
    const changed=await live.evaluate(next=>window.innerWidth!==next,width),rendered=changed?live.waitForResponse(response=>response.url().includes('/api/public/pages')):null;
    await live.setViewportSize({width,height:900});if(rendered)await rendered;
    // The response can arrive while the old node still exists and is about
    // to be replaced. Wait for the exact expected computed presentation on
    // the currently connected node, not merely an old matching ID.
    const expected=width===390?{whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'ellipsis',webkitLineClamp:'none'}:width===768?{whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'clip',webkitLineClamp:'none'}:{whiteSpace:'normal',overflowX:'hidden',textOverflow:'clip',webkitLineClamp:'2'};
    await live.waitForFunction(({id,expected})=>{const el=document.querySelector('.visual-editor-node[data-node-id="'+id+'"]');if(!el?.isConnected)return false;const surface=expected.webkitLineClamp==='2'?el.querySelector(':scope > .public-plain-text-clamp'):el;if(!surface)return false;const computed=getComputedStyle(surface);return Object.entries(expected).every(([key,value])=>computed[key]===value)}, {id:children[0],expected});
  };
  assert.deepEqual(await css(publicNode(children[0]),presentationKeys),{whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'ellipsis',webkitLineClamp:'none'},'published mobile keeps its independent ellipsis setting');
  await activateLiveWidth(768);
  assert.deepEqual(await css(publicNode(children[0]),presentationKeys),{whiteSpace:'nowrap',overflowX:'hidden',textOverflow:'clip',webkitLineClamp:'none'},'published tablet clips to one line');
  await activateLiveWidth(1366);
  assert.deepEqual(await css(publicNode(children[0]).locator(':scope > .public-plain-text-clamp'),presentationKeys),{whiteSpace:'normal',overflowX:'hidden',textOverflow:'clip',webkitLineClamp:'2'},'published desktop clamp uses its own content surface and matches the Canvas');
  assert.equal(await publicNode(children[0]).textContent(),exactText,'all published clipping modes preserve the full public text');
  await activateLiveWidth(390);
  assert.deepEqual(await css(publicNode(children[1]),logicalSizeKeys),await css(canvas(children[1]),logicalSizeKeys));
  assert.deepEqual(await css(publicNode(children[1]),outlineKeys),expectedOutline);
  assert.deepEqual(await css(canvas(children[1]),outlineKeys),expectedOutline);
  assert.equal((await css(publicNode(container),['scrollPaddingBlockStart'])).scrollPaddingBlockStart,'48px');


  assert.ok(await publicNode(container).evaluate(el=>el.scrollWidth>el.clientWidth),'horizontally scrollable card layout');
  assert.deepEqual(await publicNode(container).evaluate(el=>Array.from(el.children).filter(el=>el.matches('.visual-editor-node')).map(el=>el.dataset.nodeId)),children,'CSS flow preserves semantic order');
  const pageWriteCount=posts.length;
  await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill('512');await editor.locator('#canvasHeight').fill('888');await editor.locator('#applyCanvasWidth').click();
  await editor.locator('#canvasMode').click();await editor.locator('.canvas-custom-presets > summary').click();
  await editor.locator('#canvasDevicePresetName').fill('Creator teszt nézet');await editor.locator('#saveCanvasDevicePreset').click();
  await editor.waitForFunction(()=>document.querySelector('#canvasDevicePresetStatus')?.textContent?.includes('elmentve'));
  const customPreset=preferencesFor('layout-user').customDevicePresets[0];assert.deepEqual({label:customPreset.label,width:customPreset.width,height:customPreset.height},{label:'Creator teszt nézet',width:512,height:888});
  await editor.locator('#canvasDevicePreset').selectOption(customPreset.id);
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),512,'custom preset applies its actual CSS width');
  assert.equal(await editor.locator('.page-canvas').getAttribute('data-device'),'mobile','custom width selects the real responsive breakpoint');
  assert.equal(await editor.locator('#canvasHeight').inputValue(),'888');
  await editor.reload();
  await editor.locator('#canvasMode').click();
  await editor.locator('#canvasDevicePreset').selectOption(customPreset.id);
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),512,'account preference survives an Editor reload');
  sessionUserId='second-user';await editor.reload();await editor.locator('#canvasMode').click();
  assert.equal(await editor.locator('#canvasDevicePreset option[data-custom-preset]').count(),0,'switching creator accounts clears custom preset UI state');
  sessionUserId='layout-user';await editor.reload();await editor.locator('#canvasMode').click();
  assert.equal(await editor.locator('#canvasDevicePreset option[data-custom-preset]').count(),1,'returning to the owner restores only that account’s preset');
  await editor.locator('#canvasDevicePreset').selectOption(customPreset.id);
  assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),512);
  await editor.locator('#canvasMode').click();await editor.locator('.canvas-custom-presets > summary').click();
  editor.once('dialog',dialog=>dialog.accept());await editor.locator('#deleteCanvasDevicePreset').click();
  await editor.waitForFunction(()=>document.querySelector('#canvasDevicePresetStatus')?.textContent?.includes('elmentve'));
  assert.deepEqual(preferencesFor('layout-user').customDevicePresets,[],'deleting a preset changes only the account preference');
  assert.deepEqual(preferencesFor('second-user').customDevicePresets,[],'the second account never receives the first account’s preset');
  assert.equal(posts.length,pageWriteCount,'device preset CRUD never saves or publishes the page');
  assert.deepEqual(posts.map(post=>Boolean(post.publish)),[false,true]);assert.deepEqual(errors,[]);
});

test('ordinary layout recipe cards show actual device illustration and localized scope summary; one native Undo/Redo and zero write',async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId,rootId=activePage(model).rootId;
 execute(model,{type:'element.add',payload:{type:'container',parentId:rootId,name:'Tartalmi próba',style:{width:'320px',padding:'12px',gap:'12px',display:'flex',flexDirection:'row'}}});const id=model.selection.primaryId;
 for(const content of ['Első tartalom','Második tartalom','Harmadik tartalom'])execute(model,{type:'element.add',payload:{type:'text',parentId:id,props:{text:content}}});
 const draft=structuredClone(model.document),posts=[],root=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),json=x=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(x));};
  if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:1,isPublished:false}]});
  if(u.pathname==='/api/admin/editor'){if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:null},revisions:[{id:'revision-1',version:1}]}});posts.push(req.method);return json({ok:false,error:{code:'NO_WRITE_IN_REHEARSAL'}});}
  if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Layout UX test'}});
  const file=resolve(root,'.'+u.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
 });await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const tab=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];tab.on('pageerror',e=>errors.push(e.message));await tab.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');const node=tab.locator('.node[data-node-id="'+id+'"]');await node.waitFor();await node.evaluate(el=>el.click());
 const inspector=tab.locator('#rightDock'),openInspector=async()=>{if(await inspector.evaluate(el=>el.classList.contains('closed')))await tab.locator('#openInspector').click();};
 const recipes=tab.locator('.inspector-group-title').filter({hasText:'Elrendezési minták'}),openRecipes=async()=>{await openInspector();if(await recipes.getAttribute('aria-expanded')==='false')await recipes.click();};
 const card=preset=>tab.locator('[data-layout-preset="'+preset+'"]');
 const measure=()=>node.evaluate(el=>({display:getComputedStyle(el).display,direction:getComputedStyle(el).flexDirection,wrap:getComputedStyle(el).flexWrap,gap:getComputedStyle(el).gap,grid:getComputedStyle(el).gridTemplateColumns,children:[...el.querySelectorAll(':scope > .node')].map(n=>n.textContent)}));
 await openRecipes();const before=await measure();assert.equal(before.display,'flex');assert.equal(before.direction,'row');assert.equal(before.gap,'12px');
 const chooseDevice=async device=>{await tab.setViewportSize({width:1280,height:900});const button=tab.locator('.canvas-device-btn[data-device="'+device+'"]');await button.click();await openRecipes();await card('cards').waitFor();await tab.waitForFunction(d=>document.querySelector('[data-layout-preset="cards"] .layout-preset-preview')?.dataset.layoutDevice===d,device);};
 for(const [device,width,columns,label] of [['desktop',1280,3,'Asztali'],['tablet',768,2,'Tablet'],['mobile',390,1,'Mobil']]){
  await chooseDevice(device);await tab.setViewportSize({width,height:900});await openRecipes();const cards=card('cards');await cards.evaluate(el=>el.scrollIntoView({block:'center'}));const preview=cards.locator('.layout-preset-preview');assert.equal(await preview.getAttribute('data-layout-device'),device);assert.equal(await preview.evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),columns);assert.deepEqual(await cards.locator('.layout-preset-scope-summary [aria-current="true"] > span').allTextContents(),[label,columns+' oszlop']);assert.equal(await cards.locator('.layout-preset-scope-summary > span').count(),3);assert.equal(await card('actions').locator('.layout-preset-preview').getAttribute('data-layout-illustration'),'wrap');assert.equal(await card('actions').locator('.layout-preset-preview').evaluate(el=>getComputedStyle(el).flexWrap),'wrap');assert.equal(await card('stack').locator('.layout-preset-preview').getAttribute('data-layout-illustration'),'column');
  assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth),width);assert.ok(await cards.evaluate(el=>el.scrollWidth<=el.clientWidth+1));assert.equal(posts.length,0);
  if(process.env.YOUFREELY_LAYOUT_UX_SCREENSHOTS){await mkdir(process.env.YOUFREELY_LAYOUT_UX_SCREENSHOTS,{recursive:true});await tab.screenshot({path:resolve(process.env.YOUFREELY_LAYOUT_UX_SCREENSHOTS,'layout-preview-'+width+'.png')});}
 }
 await chooseDevice('desktop');await card('actions').click();assert.equal((await measure()).wrap,'wrap');assert.equal((await measure()).direction,'row');assert.deepEqual((await measure()).children,before.children);await tab.locator('#undo').click();assert.deepEqual(await measure(),before);await tab.locator('#redo').click();assert.equal((await measure()).wrap,'wrap');await tab.locator('#undo').click();assert.deepEqual(await measure(),before);
 const menu=tab.locator('.more-actions'),preferences=tab.locator('#openWorkspaceAppearance');if(!await preferences.isVisible())await menu.locator('summary').first().click();await preferences.click();await tab.locator('#workspaceColorMode').selectOption('light');await tab.locator('#closeWorkspaceAppearance').click();if(await menu.evaluate(el=>el.open))await menu.locator('summary').first().click();await tab.mouse.move(640,320);await tab.waitForFunction(()=>document.querySelector('.editor-app')?.dataset.workspaceColorMode==='light');await openRecipes();await card('cards').evaluate(el=>el.scrollIntoView({block:'center'}));await tab.waitForFunction(()=>{const el=document.querySelector('[data-layout-preset=cards]');return el&&getComputedStyle(el).backgroundColor==='rgb(255, 255, 255)'&&getComputedStyle(el.querySelector('.layout-preset-scope-summary')).color==='rgb(35, 39, 51)';});const colors=await card('cards').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('.layout-preset-scope-summary')).color,preview:getComputedStyle(el.querySelector('.layout-preset-preview > span')).backgroundColor}));assert.deepEqual(colors,{bg:'rgb(255, 255, 255)',fg:'rgb(35, 39, 51)',preview:'rgb(101, 83, 141)'});
 if(process.env.YOUFREELY_LAYOUT_UX_SCREENSHOTS)await tab.screenshot({path:resolve(process.env.YOUFREELY_LAYOUT_UX_SCREENSHOTS,'layout-preview-1280-light.png')});
 const headerContrast=async()=>tab.evaluate(()=>{const bg=getComputedStyle(document.querySelector('.topbar')).backgroundColor;const lum=rgb=>{const values=rgb.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2]};return ['.topbar .brand span','.topbar .top-label'].map(selector=>{const node=document.querySelector(selector),fg=getComputedStyle(node).color,a=lum(fg),b=lum(bg);return {selector,fg,bg,visible:node.getClientRects().length>0,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})});
 const lightLabels=await headerContrast();assert.ok(lightLabels.every(x=>x.visible&&x.ratio>=4.5),JSON.stringify(lightLabels));
 const inspectorSubtitle=async()=>tab.locator('#rightDock .dock-heading .panel-subtitle').evaluate(node=>{const fg=getComputedStyle(node).color,bg=getComputedStyle(node.closest('.dock-heading')).backgroundColor;const lum=rgb=>{const values=rgb.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2]};const a=lum(fg),b=lum(bg);return {fg,bg,visible:node.getClientRects().length>0,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}});
 const lightSubtitle=await inspectorSubtitle();assert.ok(lightSubtitle.visible&&lightSubtitle.ratio>=4.5,JSON.stringify(lightSubtitle));assert.equal(lightSubtitle.fg,'rgb(89, 97, 113)');
 assert.ok(lightLabels.every(x=>x.fg==='rgb(89, 97, 113)'));
 const setColorMode=async mode=>{if(!await preferences.isVisible())await menu.locator('summary').first().click();await preferences.click();await tab.locator('#workspaceColorMode').selectOption(mode);await tab.locator('#closeWorkspaceAppearance').click();if(await menu.evaluate(el=>el.open))await menu.locator('summary').first().click();await tab.mouse.move(640,320);await tab.waitForFunction(mode=>document.querySelector('.editor-app')?.dataset.workspaceColorMode===mode,mode)};
 if(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS){await mkdir(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS,{recursive:true});await tab.keyboard.press('Escape');await tab.screenshot({path:resolve(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS,'header-light.png')})}
 await tab.emulateMedia({colorScheme:'light'});await setColorMode('system');assert.deepEqual(await headerContrast(),lightLabels);assert.deepEqual(await inspectorSubtitle(),lightSubtitle);
 await tab.emulateMedia({colorScheme:'dark'});const systemDark=await headerContrast();assert.ok(systemDark.every(x=>x.visible&&x.ratio>=4.5),JSON.stringify(systemDark));assert.deepEqual(systemDark.map(x=>x.fg),['rgb(187, 201, 218)','rgb(174, 190, 211)']);
 const darkSubtitle=await inspectorSubtitle();assert.ok(darkSubtitle.visible&&darkSubtitle.ratio>=4.5);assert.equal(darkSubtitle.fg,'rgb(189, 201, 216)');
 await setColorMode('dark');assert.deepEqual(await headerContrast(),systemDark);assert.deepEqual(await inspectorSubtitle(),darkSubtitle);
 if(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS){await tab.keyboard.press('Escape');await tab.screenshot({path:resolve(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS,'header-dark.png')})}
 await setColorMode('light');
 for(const width of [768,390]){await tab.setViewportSize({width,height:900});await openInspector();assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth),width);assert.ok((await headerContrast()).every(x=>!x.visible),'existing narrow header label visibility is unchanged');const compact=await inspectorSubtitle();assert.ok(compact.visible&&compact.ratio>=4.5,JSON.stringify(compact));if(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS){await tab.keyboard.press('Escape');await openInspector();await tab.screenshot({path:resolve(process.env.YOUFREELY_HEADER_CONTRAST_SCREENSHOTS,`header-light-${width}.png`)})}}



 assert.equal(posts.length,0);assert.deepEqual(errors,[]);
});

test('container-rule Inspector reports the actual measuring ancestor and strict width boundary without changing the model', {timeout:90000}, async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId;
 const add=payload=>{execute(model,{type:'element.add',payload});return model.selection.primaryId};
 const outer=add({type:'container',parentId:activePage(model).rootId,name:'Measuring container',style:{width:'600px',padding:'0px',margin:'0px',borderWidth:'0px',boxSizing:'border-box'}});
 for(const [device,width] of [['desktop',600],['tablet',480],['mobile',320]])execute(model,{type:'responsive.set',payload:{nodeId:outer,device,patch:{width:(width+20)+'px',padding:'20px 10px 15px'}}});
 execute(model,{type:'container.responsive.set',payload:{nodeId:outer,value:{version:1,measure:true,threshold:480,mode:'none'}}});
 const inner=add({type:'grid',parentId:outer,name:'Width-aware cards',style:{display:'grid',gridTemplateColumns:'1fr 1fr'}});
 execute(model,{type:'container.responsive.set',payload:{nodeId:inner,value:{version:1,measure:false,threshold:480,mode:'stack'}}});
 add({type:'text',parentId:inner,props:{text:'First'}});add({type:'text',parentId:inner,props:{text:'Second'}});
 const orphan=add({type:'grid',parentId:activePage(model).rootId,name:'No measuring container',style:{display:'grid'}});
 execute(model,{type:'container.responsive.set',payload:{nodeId:orphan,value:{version:1,measure:false,threshold:480,mode:'stack'}}});
 const draft=structuredClone(model.document),posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'layout-fixture',role:'editor'}}});
  if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:1,isPublished:false}]});
  if(u.pathname==='/api/admin/editor'){if(req.method==='GET')return json({ok:true,data:{ownerUserId:'layout-fixture',page:{id:pageId,version:1,document:draft},revisions:[]}});posts.push(req.method);return json({ok:false})}
  if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const file=resolve(publicDir,'.'+u.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();if(server.listening)await new Promise(done=>server.close(done))}});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const editor=await browser.newPage({viewport:{width:1280,height:900}});editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
 const canvas=id=>editor.locator('.page-canvas .node[data-node-id="'+id+'"]');
 const select=async id=>{await canvas(id).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').first().click()};
 const status=editor.locator('[data-container-rule-status]');
 await select(inner);
 for(const [device,view,width,expected] of [['desktop',1280,600,'grid'],['tablet',768,480,'grid'],['mobile',390,320,'flex']]){
  await editor.setViewportSize({width:view,height:900});await editor.locator('.canvas-device-btn[data-device="'+device+'"]').evaluate(el=>el.click());await select(inner);
  assert.equal(await canvas(inner).evaluate(el=>getComputedStyle(el).display),expected);
  assert.match(await status.textContent(),new RegExp('Mérőszülő: '+width+' px'));
  assert.match(await status.textContent(),expected==='flex'?/Egymás alatt \(keskeny szabály\)/:/Eredeti elrendezés/);
  assert.equal(await editor.evaluate(()=>document.documentElement.scrollWidth),view);
  if(process.env.YOUFREELY_CONTAINER_UX_SCREENSHOTS){await mkdir(process.env.YOUFREELY_CONTAINER_UX_SCREENSHOTS,{recursive:true});await status.scrollIntoViewIfNeeded();await editor.screenshot({path:resolve(process.env.YOUFREELY_CONTAINER_UX_SCREENSHOTS,`container-rule-${view}.png`)})}
 }
 const selectMode=editor.getByLabel('Elrendezés keskeny konténerben',{exact:true});await selectMode.selectOption('grid2');assert.match(await status.textContent(),/Két oszlop/);assert.equal(await canvas(inner).evaluate(el=>getComputedStyle(el).display),'grid');
 await editor.locator('#undo').evaluate(el=>el.click());assert.match(await status.textContent(),/Egymás alatt/);assert.equal(await canvas(inner).evaluate(el=>getComputedStyle(el).display),'flex');
 await editor.locator('#redo').evaluate(el=>el.click());assert.match(await status.textContent(),/Két oszlop/);await editor.locator('#undo').evaluate(el=>el.click());assert.match(await status.textContent(),/Egymás alatt/);
 await select(orphan);assert.match(await status.textContent(),/nincs mérőszülő/);assert.equal(await canvas(orphan).evaluate(el=>getComputedStyle(el).display),'grid');
 for(const [device,view] of [['desktop',1280],['tablet',768],['mobile',390]]){
 await editor.setViewportSize({width:view,height:900});await editor.locator('.canvas-device-btn[data-device="'+device+'"]').evaluate(el=>el.click());
 await select(outer);const padding=editor.locator('[data-property-id="spacing.padding"]'),spacing=padding.locator('xpath=ancestor::section[contains(@class,"inspector-group")][1]'),spacingHeader=spacing.locator('.inspector-group-title');if(await spacingHeader.getAttribute('aria-expanded')==='false')await spacingHeader.click();
 assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px 10px 15px');
 const all=padding.getByRole('button',{name:'Felül → mind a négy',exact:true});await all.focus();assert.equal(await all.evaluate(el=>document.activeElement===el),true);await all.press('Enter');assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px');await editor.waitForFunction(()=>document.activeElement?.textContent==='Felül → mind a négy',null,{timeout:2000});
 assert.equal(await all.evaluate(el=>document.activeElement===el),true);assert.ok(await all.evaluate(el=>el.matches(':focus-visible')));
 if(process.env.YOUFREELY_SPACING_FOCUS_SCREENSHOTS){await mkdir(process.env.YOUFREELY_SPACING_FOCUS_SCREENSHOTS,{recursive:true});await all.evaluate(el=>el.scrollIntoView({block:'center'}));await editor.screenshot({path:resolve(process.env.YOUFREELY_SPACING_FOCUS_SCREENSHOTS,`spacing-focus-${view}.png`)})}
 await editor.keyboard.press('Tab');const opposite=padding.getByRole('button',{name:'Szemközti oldalak egyezzenek',exact:true});assert.equal(await opposite.evaluate(el=>document.activeElement===el),true);
 await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px 10px 15px');await editor.locator('#redo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px');await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px 10px 15px');
 await opposite.focus();await opposite.press('Space');assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px 10px');await editor.waitForFunction(()=>document.activeElement?.textContent==='Szemközti oldalak egyezzenek',null,{timeout:2000});assert.equal(await opposite.evaluate(el=>document.activeElement===el),true);await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).padding),'20px 10px 15px');
 assert.equal(await editor.evaluate(()=>document.documentElement.scrollWidth),view);
 }
 // The ordinary base-device reset action must visibly name its exact selected view.
 for(const [device,view,label] of [['desktop',1280,'Asztali'],['tablet',768,'Tablet'],['mobile',390,'Mobil']]){
  await editor.setViewportSize({width:view,height:900});await editor.locator('.canvas-device-btn[data-device="'+device+'"]').evaluate(el=>el.click());await select(outer);
  const geometry=editor.locator('.inspector-group').filter({has:editor.locator('.inspector-group-title').filter({hasText:'Geometria'})});
  const header=geometry.locator('.inspector-group-title');if(await header.getAttribute('aria-expanded')==='false')await header.click();
  assert.equal(await header.locator('small').textContent(),label);
  const reset=geometry.locator('.group-responsive-reset');assert.match(await reset.textContent(),new RegExp(label));assert.match(await reset.getAttribute('title'),new RegExp(label));
  const spacing=editor.locator('[data-property-id="spacing.padding"]').locator('xpath=ancestor::section[contains(@class,"inspector-group")][1]'),spacingHeader=spacing.locator('.inspector-group-title');if(await spacingHeader.getAttribute('aria-expanded')==='false')await spacingHeader.click();
  const spacingReset=spacing.locator('.group-responsive-reset');assert.match(await spacingReset.textContent(),new RegExp(label));assert.match(await spacingReset.getAttribute('aria-label'),new RegExp(label));
  if(process.env.YOUFREELY_VIEW_RESET_SCREENSHOTS){await mkdir(process.env.YOUFREELY_VIEW_RESET_SCREENSHOTS,{recursive:true});await reset.evaluate(el=>el.scrollIntoView({block:'center'}));await editor.screenshot({path:resolve(process.env.YOUFREELY_VIEW_RESET_SCREENSHOTS,`view-reset-${view}.png`)})}
 }
 const geometry=editor.locator('.inspector-group').filter({has:editor.locator('.inspector-group-title').filter({hasText:'Geometria'})});
 const groupReset=geometry.locator('.group-responsive-reset');assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).width),'340px');
 await groupReset.focus();assert.equal(await groupReset.evaluate(el=>document.activeElement===el),true);await groupReset.press('Enter');assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).width),'500px');
 await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).width),'340px');
 await editor.locator('#redo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).width),'500px');
 await editor.locator('#undo').evaluate(el=>el.click());assert.equal(await canvas(outer).evaluate(el=>getComputedStyle(el).width),'340px');
 assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
});

test('dirty three-device preview asks explicitly and preserves all exact viewport dimensions without publishing',{timeout:90000},async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId;
 execute(model,{type:'element.add',payload:{type:'text',parentId:activePage(model).rootId,name:'Preview heading',props:{text:'Comparison fixture'},style:{fontSize:'24px'}}});const headingId=model.selection.primaryId;
 execute(model,{type:'responsive.set',payload:{nodeId:headingId,device:'tablet',patch:{fontSize:'20px'}}});execute(model,{type:'responsive.set',payload:{nodeId:headingId,device:'mobile',patch:{fontSize:'16px'}}});
 execute(model,{type:'element.add',payload:{type:'schedule',parentId:activePage(model).rootId,name:'Schedule fixture'}});
 let draft=structuredClone(model.document),version=1;const posts=[],previewRequests=[],requests=[];
 const root=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');requests.push({path:url.pathname,method:req.method});const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:activePage(model).slug,title:'Comparison fixture',content:draft,revision:version,isPublished:false}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version}});
  }
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Comparison fixture'}});
  if(url.pathname.startsWith('/p/')){previewRequests.push(new URL(url));res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Preview URL receiver</title><p>Preview URL receiver</p>')}
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const context=await browser.newContext({viewport:{width:1366,height:900}}),editor=await context.newPage();editor.setDefaultTimeout(15000);
 const errors=[];editor.on('pageerror',error=>errors.push(error.message));
 await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
 const content=editor.locator('.page-canvas .node[data-node-id="'+headingId+'"]');await content.waitFor();const beforeNodes=await editor.locator('.page-canvas .node').count();
 const setSize=async(device,width,height)=>{await editor.locator(`.canvas-device-btn[data-device="${device}"]`).click();await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill(String(width));await editor.locator('#canvasHeight').fill(String(height));await editor.locator('#applyCanvasWidth').click();assert.equal(await editor.locator('.page-canvas').evaluate(el=>el.offsetWidth),width)};
 await setSize('desktop',1920,1080);await setSize('tablet',834,1194);await setSize('mobile',430,932);
 await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
 await content.evaluate(el=>el.click());assert.equal(await content.evaluate(el=>el.classList.contains('selected')),true);const duplicate=editor.locator('#duplicateSelection');assert.equal(await duplicate.isEnabled(),true);await duplicate.evaluate(el=>el.click());await editor.waitForFunction(count=>document.querySelectorAll('.page-canvas .node').length===count+1,beforeNodes);
 const compare=async()=>{if(!await editor.locator('#canvasViewportMenu').evaluate(el=>el.open))await editor.locator('#canvasMode').click();await editor.locator('#compareCanvasViews').click()};
 await compare();const dialog=editor.getByRole('dialog',{name:'Melyik változatot szeretnéd látni?'});await dialog.waitFor();
 assert.match(await dialog.innerText(),/nem mentett helyi módosításaid/);assert.match(await dialog.innerText(),/Nem publikál/);
 await dialog.getByRole('button',{name:'Mégse'}).click();assert.equal(posts.length,0);assert.equal(previewRequests.length,0);
 const apiActivityBefore=requests.filter(r=>r.path.startsWith('/api/')).length;
 await compare();await dialog.getByRole('button',{name:'Helyi piszkozat összehasonlítása'}).click();const local=editor.locator('#localDraftCompareDialog');await local.waitFor();
 assert.match(await local.innerText(),/Nem ment és nem publikál/);assert.match(await local.innerText(),/élő adatok/);
 for(const [device,w,h,font] of [['desktop',1920,1080,'24px'],['tablet',834,1194,'20px'],['mobile',430,932,'16px']]){
  const frameSelector=`iframe[data-local-draft-device="${device}"]`,frame=editor.frameLocator(frameSelector),element=editor.locator(frameSelector);
  assert.equal(await element.getAttribute('sandbox'),'allow-same-origin');await frame.getByText('Comparison fixture',{exact:true}).nth(1).waitFor();
  assert.equal(await frame.getByText('Comparison fixture',{exact:true}).count(),2);assert.equal(await frame.getByText('Comparison fixture',{exact:true}).first().evaluate(el=>getComputedStyle(el).fontSize),font);
  assert.deepEqual(await element.evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width:w,height:h});
  assert.equal(await frame.locator('script,form,iframe').count(),0);await frame.getByText('Élő adásrend · helyi vizuális előnézetben szünetel',{exact:true}).waitFor();
 }
 assert.equal(posts.length,0);assert.equal(previewRequests.length,0);assert.equal(requests.filter(r=>r.path.startsWith('/api/')).length,apiActivityBefore,'local visual frames never make API requests');
 await editor.setViewportSize({width:390,height:844});assert.ok(await local.evaluate(el=>el.getBoundingClientRect().width<=390),'local dialog stays within a phone screen');assert.equal(await editor.locator('iframe[data-local-draft-device=tablet]').evaluate(el=>el.contentWindow.innerWidth),834);await editor.setViewportSize({width:1366,height:900});
 await local.getByRole('button',{name:'Bezárás'}).click();await local.waitFor({state:'detached'});assert.equal(await editor.locator('.page-canvas .node').count(),beforeNodes+1);assert.equal(await editor.evaluate(()=>document.activeElement?.id),'canvasMode','local visual modal restores the accessible viewport control');
 // The sanitizer is also exercised using detached DOM with intentionally unsafe
 // markup; no untrusted script, link, external media or foreign tenant URL survives.
 const forbiddenRequests=[];await context.route('https://evil.example/**',route=>{forbiddenRequests.push(route.request().url());return route.abort()});
 const safeCheck=await editor.evaluate(async()=>{const {localDraftPreviewSrcdoc}=await import('/editor-v2/core/local-draft-preview.js?v=20261230-local-draft-compare-v1');const doc=document.implementation.createHTMLDocument('local');const root=doc.createElement('div');root.innerHTML='<script>bad()</script><a href="https://evil.example/" onclick="bad()">link</a><iframe src="https://evil.example/"></iframe><form action="https://evil.example/"><input value="text"></form><img src="https://evil.example/x.png"><img src="/creator/other/media?id=11111111-1111-4111-8111-111111111111"><img src="/api/admin/media?id=11111111-1111-4111-8111-111111111111"><picture><source srcset="https://evil.example/x.png 400w"><img src="https://evil.example/x.png"></picture><div style="background-image:url(https://evil.example/bg.png)"></div><svg><use href="https://evil.example/x.svg#shape"/></svg>';const html=localDraftPreviewSrcdoc(root,{origin:location.origin,creatorScope:'/creator/own',stylesheets:['/editor-v2/editor.css','https://evil.example/x.css']});return {hasEvil:html.includes('evil.example'),hasForeign:html.includes('/creator/other/'),hasOwn:html.includes('/api/admin/media?id=11111111-1111-4111-8111-111111111111'),hasScript:html.includes('<script'),hasForm:html.includes('<form '),policy:html.includes('Content-Security-Policy'),disabled:html.includes('disabled')};});
 assert.deepEqual(safeCheck,{hasEvil:false,hasForeign:false,hasOwn:true,hasScript:false,hasForm:false,policy:true,disabled:true});assert.deepEqual(forbiddenRequests,[],'detached DOM never initiates untrusted remote image requests');
 const oldVersion=version;await compare();const oldPopup=context.waitForEvent('page');await dialog.getByRole('button',{name:'Mentett verzió összehasonlítása'}).click();const old=await oldPopup;await old.waitForURL(/\/p\/.*preview=1/);await old.close();
 assert.equal(posts.length,0);assert.equal(version,oldVersion);assert.equal(previewRequests.length,1);
 function assertQuery(params,revision){assert.equal(params.get('compare'),'1');assert.equal(params.get('revision'),String(revision));assert.equal(params.get('pageId'),pageId);for(const [device,w,h] of [['desktop',1920,1080],['tablet',834,1194],['mobile',430,932]]){assert.equal(params.get(device+'Width'),String(w));assert.equal(params.get(device+'Height'),String(h))}}
 assertQuery(previewRequests[0].searchParams,oldVersion);await editor.bringToFront();
 await compare();const freshPopup=context.waitForEvent('page');await dialog.getByRole('button',{name:'Mentés és összehasonlítás'}).click();const fresh=await freshPopup;await fresh.waitForURL(/\/p\/.*preview=1/);await fresh.close();
 assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(version,oldVersion+1);assertQuery(previewRequests[1].searchParams,version);assert.equal(Object.values(draft.pages[pageId].nodes).filter(n=>n.type==='text').length,2);
 assert.deepEqual(errors,[]);
});

test('named layout library previews, applies, undoes and transfers personal layouts without changing geometry or publishing',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId,rootId=activePage(model).rootId;
  execute(model,{type:'element.add',payload:{type:'container',parentId:rootId,name:'Saját forrás',style:{width:'300px',padding:'8px'}}});const source=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'container',parentId:rootId,name:'Cél',style:{width:'320px',padding:'16px',backgroundColor:'#eef2ff'}}});const target=model.selection.primaryId;
  const children=[];for(const label of ['Egy','Kettő','Három']){execute(model,{type:'element.add',payload:{type:'text',parentId:target,props:{text:label}}});children.push(model.selection.primaryId)}
  let draft=structuredClone(model.document),published=structuredClone(model.document),version=1,items=[],fav=[],recent=[];
  const revisions={namedLayoutPresets:0,namedPresetFavoriteIds:0,namedPresetRecentIds:0},posts=[],writes=[];
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    const body=async()=>{let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw)};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:String(req.headers.cookie||'').includes('layout_auth=peer')?'peer-other':'layout-user'}}});
    if(u.pathname==='/api/admin/editor/preferences'){
      if(req.method==='PUT'){const patch=await body(),field=Object.keys(revisions).find(k=>Object.hasOwn(patch,k));if(!field||patch.ownerUserId!=='layout-user'||patch.baseRevisions?.[field]!==revisions[field]){res.statusCode=409;return json({ok:false,error:{code:'PREFERENCES_CONFLICT'}})}revisions[field]++;if(field==='namedLayoutPresets')items=structuredClone(patch[field]);else if(field==='namedPresetFavoriteIds')fav=structuredClone(patch[field]);else recent=structuredClone(patch[field]);writes.push(patch)}
      return json({ok:true,data:{ownerUserId:'layout-user',paletteFavoriteTypes:[],namedLayoutPresets:items,namedPresetFavoriteIds:fav,namedPresetRecentIds:recent,revisions}});
    }
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});const request=await body();posts.push(request);draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);return json({ok:true,data:{pageId,version,revisionId:'revision-'+version}})}
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test',connected:false}});
    const file=resolve(root,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));if(!file.startsWith(root+'/'))return res.writeHead(403).end();try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port,tab=await browser.newPage({viewport:{width:1366,height:900}}),visitor=await browser.newPage({viewport:{width:390,height:844}});tab.setDefaultTimeout(15000);
  const errors=[];tab.on('pageerror',e=>errors.push(e.message));const canvas=id=>tab.locator('.node[data-node-id="'+id+'"]');
  const select=async id=>{await canvas(id).evaluate(el=>el.click());if(await tab.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await tab.locator('#openInspector').click();const title=tab.locator('.inspector-group-title').filter({hasText:'Elrendezési minták'});if(await title.getAttribute('aria-expanded')==='false')await title.click()};
  const library=tab.locator('#inspectorNamedLayoutPresets'),open=async()=>{if(!await library.evaluate(el=>el.open))await library.locator(':scope > summary').click()};
  const receipt=library.locator('#namedLayoutPresetStatus'),saved=()=>receipt.filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const switchDevice=async device=>{await tab.locator('.canvas-device-btn[data-device="'+device+'"]').click()};
  await tab.goto(base+'/editor-v2/index.html');await select(source);
  await tab.getByRole('button',{name:'Három kártya elrendezésminta',exact:true}).click();
  const sourceReady=await library.evaluate(el=>{el.querySelector('#layoutPresetLibrarySelect').dataset.disclosureIdentity='kept';el.querySelector(':scope > summary').click();return {open:el.open,source:el.querySelector('#namedLayoutSourceStatus').textContent}});assert.equal(sourceReady.open,true);assert.match(sourceReady.source,/3 forrás töréspont/);await library.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await library.locator('#layoutPresetLibrarySelect').getAttribute('data-disclosure-identity'),'kept');
  await library.locator('#layoutPresetLibraryName').fill('Saját három kártya');await library.locator('#saveNamedLayoutPreset').click();await saved();
  assert.equal(items.length,1);const preset=items[0],id=preset.id;assert.equal(preset.scopes.length,3);assert.ok(!JSON.stringify(preset).includes('padding'));assert.ok(!JSON.stringify(preset).includes('"width"'));assert.equal(posts.length,0);
  await select(target);await tab.getByRole('button',{name:'Tördelődő gombsor elrendezésminta',exact:true}).click();await open();
  const size=()=>canvas(target).evaluate(el=>{const c=getComputedStyle(el);return [c.width,c.padding,c.backgroundColor]});const dimensions=await size();assert.equal(await canvas(target).evaluate(el=>getComputedStyle(el).display),'flex');
  const apply=library.locator('#applyNamedLayoutPreset');assert.equal(await apply.isEnabled(),true);await library.locator('#namedLayoutTargetPreview > summary').click();assert.match(await library.locator('#namedLayoutTargetPreview').innerText(),/3 töréspont/);
  tab.once('dialog',d=>d.dismiss());await apply.click();assert.equal(await canvas(target).evaluate(el=>getComputedStyle(el).display),'flex');
  tab.once('dialog',d=>d.accept());await apply.click();await tab.waitForFunction(id=>getComputedStyle(document.querySelector('.node[data-node-id="'+id+'"]')).display==='grid',target);
  for(const [device,cols] of [['desktop',3],['tablet',2],['mobile',1]]){await switchDevice(device);assert.equal(await canvas(target).evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),cols);assert.deepEqual(await size(),dimensions)}
  assert.equal(posts.length,0);assert.deepEqual(await canvas(target).locator(':scope > .node').evaluateAll(nodes=>nodes.map(n=>n.dataset.nodeId)),children);
  await tab.locator('#undo').click();assert.equal(await canvas(target).evaluate(el=>getComputedStyle(el).display),'flex');assert.deepEqual(await size(),dimensions);
  await switchDevice('desktop');await select(source);await tab.getByRole('button',{name:'Tördelődő gombsor elrendezésminta',exact:true}).click();
  if(!await tab.locator('#leftTabLayers').isVisible())await tab.locator('#editorMenu').click();if(await tab.locator('#leftTabLayers').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabLayers').click();
  const layer=id=>tab.locator('#layersTree .layer-row[data-node-id="'+id+'"]');
  await layer(source).click();await layer(target).click({modifiers:['Control']});
  const multi=tab.locator('#inspectorNamedLayoutMultiApply');const sync=await multi.evaluate(el=>{el.open=true;return el.querySelector('#namedLayoutMultiStatus').textContent});assert.match(sync,/2\/2 alkalmazható elem/);
  const multiPreview=multi.locator('#namedLayoutMultiPreview');await multiPreview.locator(':scope > summary').click();assert.equal(await multiPreview.locator('[data-target-node]').count(),2);const detail=multiPreview.locator('[data-target-node]').first();const synchronous=await detail.evaluate(el=>{const before=el.querySelectorAll('[data-preview-property-id]').length;el.querySelector(':scope > summary').click();return {before,open:el.open,scopes:el.querySelectorAll(':scope > section').length,fields:el.querySelectorAll('[data-preview-property-id]').length}});assert.equal(synchronous.before,0);assert.equal(synchronous.open,true);assert.equal(synchronous.scopes,3);assert.ok(synchronous.fields>0,'open click synchronously hydrates the actual diff fields');
  const multiApply=multi.locator('#applyNamedLayoutPresetMultiple');tab.once('dialog',d=>d.dismiss());await multiApply.click();for(const n of [source,target])assert.equal(await canvas(n).evaluate(el=>getComputedStyle(el).display),'flex');
  tab.once('dialog',d=>d.accept());await multiApply.click();
  for(const [device,cols] of [['desktop',3],['tablet',2],['mobile',1]]){await switchDevice(device);for(const n of [source,target])assert.equal(await canvas(n).evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),cols)}
  await tab.locator('#undo').click();for(const n of [source,target])assert.equal(await canvas(n).evaluate(el=>getComputedStyle(el).display),'flex');assert.equal(posts.length,0);
  await switchDevice('desktop');await select(target);await tab.locator('.inspector-lock-toggle').check();await layer(source).click();await layer(target).click({modifiers:['Control']});assert.match(await multi.locator('#namedLayoutMultiStatus').textContent(),/1\/2 alkalmazható elem/);assert.equal(await multiApply.isDisabled(),true);
  await select(target);await tab.locator('.inspector-lock-toggle').uncheck();
  await layer(source).click();await layer(children[0]).click({modifiers:['Control']});assert.match(await multi.locator('#namedLayoutMultiStatus').textContent(),/1\/2 alkalmazható elem/);assert.equal(await multiApply.isDisabled(),true);
  await switchDevice('desktop');await select(target);await open();tab.once('dialog',d=>d.accept());await apply.click();await tab.waitForFunction(id=>getComputedStyle(document.querySelector('.node[data-node-id="'+id+'"]')).display==='grid',target);await switchDevice('desktop');
  const catalog=tab.locator('#inspectorNamedPresetCatalog');if(!await catalog.evaluate(el=>el.open))await catalog.locator(':scope > summary').click();
  const row=catalog.locator('[data-preset-id="'+id+'"]');await row.waitFor();await row.locator('[data-preset-favorite]').click();await tab.waitForFunction(id=>document.querySelector('[data-preset-favorite="'+id+'"]')?.getAttribute('aria-pressed')==='true',id);assert.deepEqual(fav,[id]);assert.deepEqual(recent,[id]);await row.locator('[data-preset-jump]').click();assert.equal(await library.evaluate(el=>el.open),true);
  await library.locator('#layoutPresetLibraryName').fill('Másolat');await library.locator('#duplicateNamedLayoutPreset').click();await saved();assert.equal(items.length,2);
  const transfer=library.locator('#namedLayoutPresetTransfer');if(!await transfer.evaluate(el=>el.open))await transfer.locator(':scope > summary').click();
  const download=tab.waitForEvent('download');await transfer.locator('#exportNamedLayoutPresets').click();const file=await (await download).path(),exported=JSON.parse(await readFile(file,'utf8'));assert.equal(exported.kind,'youfreely-named-layout-presets');assert.equal(exported.items.length,2);
  tab.once('dialog',d=>d.accept());await library.locator('#deleteNamedLayoutPreset').click();await saved();assert.equal(items.length,1);
  exported.items=exported.items.filter(p=>p.label==='Másolat');await transfer.locator('input[type=file]').setInputFiles({name:'layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});await transfer.locator('#applyNamedLayoutPresetsImport').click();await saved();assert.equal(items.length,2);assert.notEqual(items[1].id,exported.items[0].id);
  await library.locator('#layoutPresetLibraryName').fill('Átnevezett minta');await library.locator('#renameNamedLayoutPreset').click();await saved();assert.equal(items[1].label,'Átnevezett minta');
  tab.once('dialog',d=>d.accept());await library.locator('#replaceNamedLayoutPreset').click();await saved();assert.equal(items[1].label,'Átnevezett minta');
  await tab.locator('.inspector-lock-toggle').check();await library.locator('#namedLayoutTargetStatus').filter({hasText:'Zárolt vagy csak olvasható'}).waitFor();assert.equal(await apply.isDisabled(),true);await tab.locator('.inspector-lock-toggle').uncheck();
  await tab.setViewportSize({width:390,height:844});if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();await open();
  for(const control of ['#layoutPresetLibraryName','#layoutPresetLibrarySelect','#saveNamedLayoutPreset','#applyNamedLayoutPreset'])assert.ok(await library.locator(control).evaluate(el=>el.getBoundingClientRect().height>=44),control+' mobile touch height');
  assert.equal(await library.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'layout library fits mobile Inspector');
  await tab.setViewportSize({width:1366,height:900});await select(target);await open();
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));assert.equal(posts.at(-1).publish,false);assert.equal(published.pages[pageId].nodes[target].metadata?.layoutVersion,undefined);assert.deepEqual(draft.pages[pageId].nodes[target].children,children);assert.ok(!JSON.stringify(draft).includes(id));
  await tab.reload();await select(target);assert.equal(await canvas(target).evaluate(el=>getComputedStyle(el).display),'grid');await open();assert.equal(await library.locator('#layoutPresetLibrarySelect option').count(),2);
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));assert.equal(posts.at(-1).publish,true);
  await visitor.goto(base+'/p/test');const live=visitor.locator('[data-node-id="'+target+'"]');await live.waitFor();assert.equal(await live.evaluate(el=>getComputedStyle(el).display),'grid');assert.equal(await live.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
  // A concurrent preference write prevents overwriting the user's library.
  await select(target);await open();const prior=structuredClone(items);revisions.namedLayoutPresets++;
  await library.locator('#layoutPresetLibraryName').fill('Ütköző mentés');await library.locator('#renameNamedLayoutPreset').click();
  await receipt.filter({hasText:'Másik munkamenet módosította'}).waitFor();assert.deepEqual(items,prior);assert.equal(await apply.isDisabled(),true);
  await tab.reload();await select(target);await open();if(!await transfer.evaluate(el=>el.open))await transfer.locator(':scope > summary').click();
  const unexpected=[];tab.on('download',d=>unexpected.push(d.suggestedFilename()));const oldPosts=posts.length;
  await tab.context().addCookies([{name:'layout_auth',value:'peer',url:base}]);await transfer.locator('#exportNamedLayoutPresets').click();
  await tab.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));assert.equal(await library.count(),0);assert.equal(await catalog.count(),0);assert.deepEqual(unexpected,[]);assert.equal(await tab.locator('#save').isDisabled(),true);assert.equal(posts.length,oldPosts);assert.deepEqual(items,prior);assert.deepEqual(errors,[]);
});
