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

// Real Chromium shell, with a deterministic visualViewport event double for
// the mobile OS keyboard (headless Chromium cannot invoke the physical IME).
test('mobile workspace preserves drawer focus, selection and keyboard-safe geometry',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId,rootId=activePage(model).rootId;
  const add=name=>{execute(model,{type:'element.add',payload:{type:'text',name,parentId:rootId,props:{text:name}}});return model.selection.primaryId};
  const firstId=add('First text'),secondId=add('Second text');
  const fixture=structuredClone(model.document),posts=[];
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}))};
    if(url.pathname==='/api/admin/pages')return json(url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'mobile',title:'Mobile test',content:fixture,revision:1,isPublished:false}]);
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({page:{id:pageId,document:fixture,publishedRevisionId:null},revisions:[]});
      let body='';for await(const chunk of req)body+=chunk;posts.push(JSON.parse(body));return json({pageId,version:2,revisionId:'r2'});
    }
    if(url.pathname.startsWith('/api/'))return json({});
    const file=resolve(publicDir,'.'+url.pathname);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:320,height:850},hasTouch:true,isMobile:true});
  editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',error=>errors.push(error.message));
  await editor.addInitScript(()=>{
    const fake=new EventTarget();let height=null,offsetTop=0,scale=1;
    Object.defineProperties(fake,{height:{get:()=>height??innerHeight},offsetTop:{get:()=>offsetTop},scale:{get:()=>scale},width:{get:()=>innerWidth},offsetLeft:{get:()=>0}});
    Object.defineProperty(window,'visualViewport',{value:fake});
    window.setTestVisualViewport=({height:newHeight=null,offsetTop:newTop=0,scale:newScale=1}={})=>{height=newHeight;offsetTop=newTop;scale=newScale;fake.dispatchEvent(new Event('resize'));fake.dispatchEvent(new Event('scroll'))};
  });
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  const assertNoShellOverflow=async label=>{
    const geometry=await editor.evaluate(()=>({viewport:document.documentElement.clientWidth,content:document.documentElement.scrollWidth}));
    assert.ok(geometry.content<=geometry.viewport,`${label}: editor shell has no horizontal overflow at 320px: ${JSON.stringify(geometry)}`);
  };
  await assertNoShellOverflow('initial workspace');
  const node=id=>editor.locator(`.node[data-node-id="${id}"]`);
  const row=id=>editor.locator(`#layersTree .layer-row[data-node-id="${id}"]`);
  const activeMatches=selector=>editor.waitForFunction(selector=>document.activeElement?.matches(selector),selector);
  const selectedIds=()=>editor.locator('#canvas .node.selected').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId));
  const nameSelector='#inspectorBody [data-property-id="advanced.nodeName"] input';
  const field=editor.locator(nameSelector);
  await node(firstId).waitFor({state:'attached'});
  await node(firstId).dispatchEvent('click',{bubbles:true});
  assert.deepEqual(await selectedIds(),[firstId]);
  // Exercise the actual mobile shell controls, not only the editor's public
  // panel API: open the Layers drawer, choose its tab, then switch to Inspector.
  await editor.locator('#editorMenu').tap();
  await editor.waitForFunction(()=>!document.querySelector('#leftDock')?.classList.contains('closed'));
  await editor.locator('#leftTabLayers').tap();
  await row(firstId).waitFor({state:'visible'});
  assert.equal(await editor.locator('#leftTabLayers').getAttribute('aria-selected'),'true','the mobile Layers tab exposes its active state');
  assert.equal(await row(firstId).getAttribute('aria-selected'),'true','the layer drawer mirrors the existing Canvas selection');
  await editor.locator('#openInspector').tap();
  await field.waitFor({state:'visible'});
  assert.equal(await row(firstId).getAttribute('aria-selected'),'true','switching to Inspector keeps layer selection synchronized');
  await assertNoShellOverflow('Inspector open');
  for(let i=0;i<18;i++) {
    await editor.keyboard.press(i%2===0?'Tab':'Shift+Tab');
    assert.equal(await editor.evaluate(()=>Boolean(document.activeElement?.closest('#leftDock,.canvas-area,[inert],[hidden]'))),false,'Tab cannot enter hidden/inactive editor surfaces');
  }
  await field.focus();
  const oldField=await field.elementHandle();
  await field.evaluate(el=>el.setSelectionRange(1,4));
  // Programmatic switch is also used by Editor actions. It must not bookmark
  // the input inside the becoming-inert Inspector as the left drawer's opener.
  await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers'));
  await activeMatches('#leftTabLayers');
  assert.equal(await editor.locator('#leftTabLayers').getAttribute('aria-selected'),'true','switching back to Layers restores its last focused tab');
  assert.equal(await editor.locator('#rightDock').evaluate(el=>el.inert),true);
  assert.equal(await editor.locator('.canvas-area').evaluate(el=>el.inert),true);
  // Re-selecting the same node is a real app rerender of Inspector controls.
  await row(firstId).click();
  assert.equal(await oldField.evaluate(el=>el.isConnected),false,'real Inspector rerender replaced the old input');
  assert.deepEqual(await selectedIds(),[firstId]);
  await editor.evaluate(()=>window.sanciEditor.openPanel('right'));
  await activeMatches(nameSelector);
  assert.deepEqual(await field.evaluate(el=>[el.selectionStart,el.selectionEnd]),[1,4]);
  assert.equal(await editor.locator('#leftDock').evaluate(el=>el.inert),true);
  assert.deepEqual(await selectedIds(),[firstId]);
  // Keyboard opening temporarily hides the fixed bottom action bar and makes
  // the panel fill only the remaining visible workspace. No saved state moves.
  const before=await editor.locator('#rightDock').boundingBox();
  await editor.evaluate(()=>window.setTestVisualViewport({height:480}));
  await editor.waitForFunction(()=>document.querySelector('#app').dataset.editorKeyboardOpen==='true');
  await editor.waitForFunction(()=>document.activeElement.getBoundingClientRect().bottom<=480);
  assert.equal(await editor.locator('.mobile-bottom-bar').isVisible(),false);
  const sheet=await editor.locator('#rightDock').boundingBox();
  await assertNoShellOverflow('Inspector above virtual keyboard');
  assert.ok(sheet.y+sheet.height<=481,`sheet bottom ${sheet.y+sheet.height} overlays virtual keyboard`);
  assert.equal(await editor.locator('#save').isVisible(),true);
  assert.equal(await editor.locator('#openInspector').isVisible(),true);
  assert.deepEqual(await selectedIds(),[firstId]);
  await editor.evaluate(()=>window.setTestVisualViewport());
  await editor.waitForFunction(()=>!document.querySelector('#app').dataset.editorKeyboardOpen);
  assert.equal(await editor.locator('.mobile-bottom-bar').isVisible(),true);
  assert.deepEqual(await editor.locator('#rightDock').boundingBox(),before);
  // Pinch zoom is not the keyboard. Leave the normal responsive shell alone.
  await editor.evaluate(()=>window.setTestVisualViewport({height:425,scale:2}));
  await editor.waitForTimeout(70);
  assert.equal(await editor.locator('#app').getAttribute('data-editor-keyboard-open'),null);
  await editor.evaluate(()=>window.setTestVisualViewport());
  // Composition input owns Escape to cancel its draft; a drawer-level
  // Escape on the panel control closes the sheet and restores the opener.
  await editor.keyboard.press('Escape');
  assert.equal(await editor.locator('#rightDock').evaluate(el=>el.inert),false);
  await editor.locator('#rightDock [data-collapse="right"]').focus();
  await editor.keyboard.press('Escape');
  await activeMatches('#openInspector');
  assert.equal(await editor.locator('.canvas-area').evaluate(el=>el.inert),false);
  // A different selected node must not recover a stale keyed input bookmark.
  await editor.locator('#openInspector').tap();
  await field.focus();
  await editor.locator('#editorMenu').tap();
  await row(secondId).click();
  await editor.evaluate(()=>window.sanciEditor.openPanel('right'));
  await activeMatches('#rightDock [data-collapse="right"]');
  assert.deepEqual(await selectedIds(),[secondId]);
  await editor.locator('#mobileBackdrop').click({position:{x:10,y:15}});
  await activeMatches('#editorMenu');
  assert.equal(await editor.locator('#rightDock').evaluate(el=>el.inert),true);
  assert.equal(await editor.locator('#saveStatus').textContent(),'Mentve');
  // A 683 CSS px desktop viewport models the reflow width of 200% browser
  // zoom on a 1366 CSS px display. Headless Chromium does not expose browser
  // chrome zoom commands to a page, so this checks the CSS reflow boundary
  // without claiming to emulate the browser's native zoom UI.
  const zoomEquivalent=await browser.newPage({viewport:{width:683,height:850}});
  zoomEquivalent.setDefaultTimeout(10000);zoomEquivalent.on('pageerror',error=>errors.push(error.message));
  await zoomEquivalent.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await zoomEquivalent.locator('.page-canvas').waitFor({state:'attached'});
  assert.equal(await zoomEquivalent.evaluate(()=>innerWidth),683,'the reflow viewport is half of 1366 CSS pixels');
  const assertZoomEquivalentNoOverflow=async label=>{
    const geometry=await zoomEquivalent.evaluate(()=>({viewport:document.documentElement.clientWidth,content:document.documentElement.scrollWidth}));
    assert.ok(geometry.content<=geometry.viewport,`${label}: 683px reflow has no horizontal overflow: ${JSON.stringify(geometry)}`);
  };
  await assertZoomEquivalentNoOverflow('initial workspace');
  await zoomEquivalent.locator('#openInspector').click();
  await zoomEquivalent.waitForFunction(()=>!document.querySelector('#rightDock')?.classList.contains('closed'));
  await assertZoomEquivalentNoOverflow('Inspector open');
  // Owner-observed native Chrome 150% and 200% CSS viewports: the old
  // multi-row toolbar plus fixed mobile actions could move the entire canvas
  // below the visible window, even in Canvas focus mode.
  for(const viewport of [{width:1013,height:421},{width:760,height:315},{width:521,height:426},{width:600,height:426},{width:640,height:426},{width:640,height:450},{width:720,height:450},{width:320,height:450},{width:280,height:426},{width:250,height:427},{width:278,height:336},{width:278,height:322},{width:285,height:322},{width:285,height:427},{width:280,height:329},{width:282,height:322},{width:320,height:329},{width:320,height:336},{width:320,height:427}]){
    await zoomEquivalent.setViewportSize(viewport);
    if(!await zoomEquivalent.locator('.workspace').evaluate(el=>el.classList.contains('canvas-focus')))await zoomEquivalent.locator('#mobileCanvasFocus').click();
    await zoomEquivalent.waitForFunction(()=>document.querySelector('.workspace').classList.contains('canvas-focus'));
    const geometry=await zoomEquivalent.evaluate(()=>{const canvas=document.querySelector('#canvas'),r=canvas.getBoundingClientRect(),bar=document.querySelector('.mobile-bottom-bar').getBoundingClientRect();const visibleBottom=Math.min(r.bottom,bar.top,innerHeight),visibleHeight=Math.max(0,visibleBottom-Math.max(0,r.top));const hit=document.elementFromPoint(Math.min(innerWidth-1,r.left+24),Math.max(0,r.top)+Math.min(visibleHeight/2,24));return {headerHeight:document.querySelector('.topbar').getBoundingClientRect().height,toolbarHeight:document.querySelector('.canvas-toolbar').getBoundingClientRect().height,breadcrumbHeight:document.querySelector('.selection-breadcrumb').getBoundingClientRect().height,canvasTop:r.top,canvasBottom:r.bottom,barTop:bar.top,visibleHeight,canvasHit:!!hit&&canvas.contains(hit),scrollable:canvas.scrollHeight>canvas.clientHeight,overflow:document.documentElement.scrollWidth>innerWidth}});
    assert.ok(geometry.visibleHeight>=96&&geometry.canvasHit&&geometry.scrollable&&!geometry.overflow,`the actual loaded editing canvas remains usable at ${viewport.width}×${viewport.height}: ${JSON.stringify(geometry)}`);
    t.diagnostic(`${viewport.width}×${viewport.height}: ${JSON.stringify(geometry)}`);
    if(viewport.width<=700){
      await zoomEquivalent.waitForFunction(()=>['selectTool','panTool'].every(id=>Number.parseFloat(getComputedStyle(document.getElementById(id)).minWidth)>=44));
      await zoomEquivalent.locator('.canvas-toolbar').evaluate(el=>el.scrollLeft=0);
      const toolbar=await zoomEquivalent.evaluate(()=>{const first=document.querySelector('#selectTool').getBoundingClientRect(),pan=document.querySelector('#panTool').getBoundingClientRect(),d=document.querySelector('.canvas-devices').getBoundingClientRect(),strip=document.querySelector('.canvas-toolbar').getBoundingClientRect();return {width:first.width,panWidth:pan.width,devicesStart:d.left,devicesEnd:d.right,stripStart:strip.left,stripEnd:strip.right,rootWidth:document.documentElement.scrollWidth}});
      assert.ok(toolbar.width>=44&&toolbar.width<=72&&toolbar.panWidth>=44&&toolbar.panWidth<=72,`short controls retain compact 44px targets, not full-width bars: ${JSON.stringify(toolbar)}`);
      t.diagnostic(`compact toolbar ${viewport.width}px: ${JSON.stringify(toolbar)}`);
      assert.ok(toolbar.devicesStart>=toolbar.stripStart-1&&toolbar.devicesEnd<=toolbar.stripEnd+1,`device switcher is initially reachable without scrolling: ${JSON.stringify(toolbar)}`);
    }
    for(const id of ['save','publish','openInspector','editorMenu','pageSelect','mobileUndo','mobileRedo','mobileCanvasFocus','mobileFit','mobileZoomOut','mobileZoomIn','mobilePreview']){
      const target=zoomEquivalent.locator('#'+id),visible=await target.isVisible(),pagePickerMovesToPanel=id==='pageSelect'&&viewport.width<=360&&viewport.height<=360;
      assert.equal(visible,!pagePickerMovesToPanel,`${id} has the expected compact-header visibility at ${viewport.width}×${viewport.height}`);
      if(pagePickerMovesToPanel)continue;
      const reachable=await target.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {ok:r.top>=0&&r.bottom<=innerHeight+1&&el.contains(hit),rect:r.toJSON(),hit:hit?.id||hit?.className}});
      assert.equal(reachable.ok,true,`${id} reachable at ${viewport.width}×${viewport.height}: ${JSON.stringify(reachable)}`);
    }
    assert.equal(await zoomEquivalent.getByRole('button',{name:'Mentés'}).isVisible(),true,`Save retains its accessible Hungarian name at ${viewport.width}×${viewport.height}`);
    assert.equal(await zoomEquivalent.getByRole('button',{name:'Publikálás'}).isVisible(),true,`Publish retains its accessible Hungarian name at ${viewport.width}×${viewport.height}`);
    if(viewport.width<=290&&viewport.height<=480){
      const header=await zoomEquivalent.evaluate(()=>{
        const ids=['save','publish','openInspector','editorMenu'];
        const actions=ids.map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,rect:r.toJSON(),hit:el.contains(hit),textOverflow:el.scrollWidth>el.clientWidth}});
        const save=document.getElementById('save'),range=document.createRange();range.selectNodeContents(save);
        const text=range.getBoundingClientRect(),button=save.getBoundingClientRect(),after=getComputedStyle(save,'::after');
        return {actions,saveText:{left:text.left,right:text.right,lineCount:range.getClientRects().length,buttonLeft:button.left,buttonRight:button.right,pseudoContent:after.content,pseudoWidth:after.width,scrollWidth:save.scrollWidth,clientWidth:save.clientWidth}};
      });
      assert.ok(header.actions.every(item=>item.rect.left>=-1&&item.rect.right<=viewport.width+1&&item.rect.width>=44&&item.rect.height>=44&&item.hit),`narrow short header controls are fully visible, tappable and hit-testable at ${viewport.width}×${viewport.height}: ${JSON.stringify(header)}`);
      assert.ok(header.saveText.left>=header.saveText.buttonLeft-1&&header.saveText.right<=header.saveText.buttonRight+1,`Save label and icon treatment fit within the Save target at ${viewport.width}×${viewport.height}: ${JSON.stringify(header.saveText)}`);
      assert.equal(header.saveText.lineCount,1,`Save keeps a readable one-line label at ${viewport.width}×${viewport.height}: ${JSON.stringify(header.saveText)}`);
      assert.ok(header.actions.every(item=>!item.textOverflow),`narrow short action labels fit at ${viewport.width}×${viewport.height}: ${JSON.stringify(header)}`);
      assert.ok(header.saveText.pseudoContent==='none'||header.saveText.pseudoContent==='normal',`the decorative Save glyph yields to its visible accessible label at ${viewport.width}×${viewport.height}: ${JSON.stringify(header.saveText)}`);
      t.diagnostic(`narrow header ${viewport.width}×${viewport.height}: ${JSON.stringify(header)}`);
    }
    if(viewport.width<=360&&viewport.height<=360){
      await zoomEquivalent.locator('#editorMenu').click();
      await zoomEquivalent.waitForFunction(()=>!document.querySelector('#leftDock')?.classList.contains('closed'));
      assert.equal(await zoomEquivalent.locator('#leftDock [data-content="pages"]').isVisible(),true,'the page picker remains available from the compact header menu');
      await zoomEquivalent.locator('#editorMenu').click();
      await zoomEquivalent.waitForFunction(()=>document.querySelector('#leftDock')?.classList.contains('closed'));
    }
    for(const id of ['selectTool','panTool','structureModeToggle','openPublicParity','canvasAlignmentMenu','canvasMode']){
      const target=zoomEquivalent.locator('#'+id);await target.scrollIntoViewIfNeeded();
      const reached=await target.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),parent=el.closest('.canvas-toolbar');return {ok:r.top>=0&&r.bottom<=innerHeight+1&&el.contains(hit),rect:r.toJSON(),hit:hit?.id||hit?.className,scroll:parent.scrollLeft,scrollWidth:parent.scrollWidth,clientWidth:parent.clientWidth}});assert.ok(reached.ok,`${id} remains reachable in the compact toolbar at ${viewport.width}×${viewport.height}: ${JSON.stringify(reached)}`);
    }
    // Scrollable toolbar popovers and overflow actions must remain usable,
    // not merely visible as inert toolbar labels.
    await zoomEquivalent.locator('#canvasMode').click();
    const widthField=zoomEquivalent.locator('#canvasWidth');await widthField.scrollIntoViewIfNeeded();
    assert.equal(await widthField.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=document.querySelector('.mobile-bottom-bar').getBoundingClientRect().top+1&&el.contains(hit)}),true,'viewport controls are usable in the short popup');
    await widthField.focus();await zoomEquivalent.keyboard.press('Escape');
    await zoomEquivalent.locator('#canvasAlignmentMenu').scrollIntoViewIfNeeded();await zoomEquivalent.locator('#canvasAlignmentMenu').click();
    const grid=zoomEquivalent.locator('#canvasGridToggle');await grid.scrollIntoViewIfNeeded();
    assert.equal(await grid.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=document.querySelector('.mobile-bottom-bar').getBoundingClientRect().top+1&&el.contains(hit)}),true,'alignment popup is usable');
    await zoomEquivalent.locator('#canvasAlignmentMenu').click();
    await zoomEquivalent.locator('.more-actions > summary').click();
    const lastAction=zoomEquivalent.locator('#openWorkspaceAppearance');await lastAction.scrollIntoViewIfNeeded();
    assert.equal(await lastAction.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=0&&r.bottom<=document.querySelector('.mobile-bottom-bar').getBoundingClientRect().top+1&&el.contains(hit)}),true,'overflow menu remains scrollable to its final action');
    await zoomEquivalent.locator('.more-actions > summary').click();
    const canvas=zoomEquivalent.locator('#canvas');await canvas.focus();assert.equal(await canvas.evaluate(el=>document.activeElement===el),true);
    await canvas.evaluate(el=>el.scrollTop=100);assert.ok(await canvas.evaluate(el=>el.scrollTop>0),'canvas itself remains scrollable');
  }
  await zoomEquivalent.close();
  for(const viewport of [{width:280,height:426},{width:320,height:450},{width:250,height:427},{width:285,height:427},{width:280,height:329},{width:282,height:322},{width:320,height:329},{width:320,height:427}]){
    const touchPage=await browser.newPage({viewport,isMobile:true,hasTouch:true});
    touchPage.on('pageerror',error=>errors.push(error.message));
    await touchPage.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
    await touchPage.locator('.page-canvas').waitFor({state:'attached'});
    if(!await touchPage.locator('.workspace').evaluate(el=>el.classList.contains('canvas-focus')))await touchPage.locator('#mobileCanvasFocus').tap();
    const geometry=await touchPage.evaluate(()=>{const canvas=document.querySelector('#canvas'),r=canvas.getBoundingClientRect(),bar=document.querySelector('.mobile-bottom-bar').getBoundingClientRect(),h=Math.max(0,Math.min(r.bottom,bar.top,innerHeight)-r.top);const hit=document.elementFromPoint(r.left+24,r.top+Math.min(h/2,24));const ids=['save','publish','editorMenu','openInspector','mobileUndo','mobileRedo','mobileCanvasFocus','mobileFit','mobileZoomOut','mobileZoomIn','mobilePreview'];return {coarse:matchMedia('(pointer:coarse)').matches,visibleHeight:h,canvasHit:!!hit&&canvas.contains(hit),overflow:document.documentElement.scrollWidth>innerWidth,controls:ids.map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,width:r.width,height:r.height,reachable:!!hit&&el.contains(hit)}})}});
    assert.ok(geometry.coarse&&geometry.visibleHeight>=96&&geometry.canvasHit&&!geometry.overflow&&geometry.controls.every(c=>c.width>=44&&c.height>=44&&c.reachable),`touch short viewport retains a real canvas and 44px main controls: ${JSON.stringify(geometry)}`);
    t.diagnostic(`touch ${viewport.width}×${viewport.height}: ${JSON.stringify(geometry)}`);
    await touchPage.close();
  }
  assert.deepEqual(posts,[],'panel/keyboard operations must never save or mutate the model');
  assert.deepEqual(errors,[]);
});
