import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import test from 'node:test';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {EDITOR_ACTIONS} from '../../public/editor-v2/ui/action-catalog.js';

const root=resolve(import.meta.dirname,'../../public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
function createFixtureServer(){
  const document=createDocument();
  const pageId=document.activePageId;
  const draft=structuredClone(document);
  const editorWrites=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'editor-proba',title:'Próbaoldal',content:draft,revision:1,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:null},revisions:[]}});
      let body='';for await(const chunk of req)body+=chunk;editorWrites.push(JSON.parse(body));
      return json({ok:true,data:{pageId,version:2,revisionId:'test-revision',published:false}});
    }
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  return {server,editorWrites};
}
async function startBrowser(t){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(()=>browser.close());
  return browser;
}
async function openEditor(t,{width,height,isMobile=false,hasTouch=false}={}){
  const fixture=createFixtureServer();
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));
  t.after(()=>new Promise(done=>fixture.server.close(done)));
  const browser=await startBrowser(t);
  const context=await browser.newContext({viewport:{width,height},isMobile,hasTouch});
  t.after(()=>context.close());
  const page=await context.newPage();page.setDefaultTimeout(8000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${fixture.server.address().port}/editor-v2/index.html`,{waitUntil:'load'});
  await page.locator('.page-canvas .node').first().waitFor();
  return {...fixture,page,errors};
}

test('desktop actions show persistent, dismissible plain-language explanations on hover and focus',async t=>{
  const {page,errors}=await openEditor(t,{width:1366,height:900});
  const layers=page.locator('#leftTabLayers');
  assert.equal(await layers.getAttribute('data-editor-icon'),EDITOR_ACTIONS.layers.icon);
  assert.equal(await page.locator('#leftTabNavigation').getAttribute('data-editor-icon'),EDITOR_ACTIONS.navigation.icon);
  assert.notEqual(await layers.getAttribute('data-editor-icon'),await page.locator('#leftTabNavigation').getAttribute('data-editor-icon'));
  const tooltip=page.locator('#editorActionTooltip');
  await layers.hover();
  await tooltip.waitFor({state:'visible'});
  assert.equal((await tooltip.textContent()).trim(),EDITOR_ACTIONS.layers.description);
  assert.equal(await tooltip.evaluate(element=>getComputedStyle(element).pointerEvents),'none','a visible tooltip must not block the Editor controls beneath it');
  assert.deepEqual((await layers.getAttribute('aria-describedby')).split(/\s+/u),['editorActionTooltip'],'the visible tooltip replaces the identical persistent description instead of making assistive technology read it twice');
  const tooltipBox=await tooltip.boundingBox();
  await page.mouse.move(tooltipBox.x+tooltipBox.width/2,tooltipBox.y+tooltipBox.height/2);
  await page.waitForTimeout(500);
  assert.equal(await tooltip.isVisible(),true,'the pointer can move onto and read the explanation');
  await page.locator('#leftTabNavigation').click();
  assert.equal(await page.locator('#leftPanelNavigation').isVisible(),true,'a visible explanation never intercepts another panel action');
  const menu=page.locator('#editorMenu');
  assert.equal(await menu.getAttribute('data-editor-action'),'closeLeftPanel','the menu icon reflects its open panel state');
  assert.equal(await menu.getAttribute('aria-label'),EDITOR_ACTIONS.closeLeftPanel.label);
  await menu.click();
  assert.equal(await menu.getAttribute('data-editor-action'),'openLeftPanel','closing the panel changes back to the open action');
  await menu.click();
  assert.equal(await menu.getAttribute('data-editor-action'),'closeLeftPanel','reopening the panel restores the close action');
  const inspectorToggle=page.locator('#openInspector');
  assert.equal(await inspectorToggle.getAttribute('data-editor-action'),'openRightPanel');
  await inspectorToggle.click();
  assert.equal(await inspectorToggle.getAttribute('data-editor-action'),'closeRightPanel','Inspector toggle explains that it can now close settings');
  await inspectorToggle.click();
  assert.equal(await inspectorToggle.getAttribute('data-editor-action'),'openRightPanel');
  await page.keyboard.press('Escape');
  assert.equal(await tooltip.isVisible(),false,'Escape dismisses the hover explanation');
  assert.ok(!(await layers.getAttribute('aria-describedby')).split(/\s+/u).includes('editorActionTooltip'));

  await page.locator('#save').focus();
  await tooltip.waitFor({state:'visible'});
  assert.equal((await tooltip.textContent()).trim(),EDITOR_ACTIONS.saveDraft.description);
  assert.deepEqual((await page.locator('#save').getAttribute('aria-describedby')).split(/\s+/u),['editorActionTooltip'],'focused Save references only the visible copy of its action help');
  assert.equal(await page.locator('#save').getAttribute('aria-label'),null,'a visible safe-action label stays visible');
  assert.equal(await page.locator('#publish').getAttribute('aria-label'),null,'Publish stays visibly distinct from Save');
  await page.keyboard.press('Escape');
  assert.equal(await tooltip.isVisible(),false);
  assert.deepEqual((await page.locator('#save').getAttribute('aria-describedby')).split(/\s+/u),['editor-action-description-saveDraft'],'after dismissing the tooltip, the persistent description is restored');
  assert.deepEqual(errors,[],'the shell and its icon/help modules produce no browser error');
});

test('visible Editor controls expose a non-empty accessible name',async t=>{
  const {page,errors}=await openEditor(t,{width:1366,height:900});
  const findUnnamed=()=>page.evaluate(()=>{
    const visible=element=>{
      const style=getComputedStyle(element),rect=element.getBoundingClientRect();
      return !element.hidden&&element.getAttribute('aria-hidden')!=='true'&&style.display!=='none'&&style.visibility!=='hidden'&&rect.width>0&&rect.height>0;
    };
    const name=element=>{
      const labelledBy=element.getAttribute('aria-labelledby');
      const referenced=labelledBy?.split(/\s+/u).map(id=>document.getElementById(id)?.textContent||'').join(' ');
      const labels=[...(element.labels||[])].map(label=>label.textContent||'').join(' ');
      return (element.getAttribute('aria-label')||referenced||labels||element.getAttribute('title')||element.innerText||element.value||'').replace(/\s+/gu,' ').trim();
    };
    return [...document.querySelectorAll('button,[role="button"],input:not([type="hidden"]),select,textarea,[role="tab"],[role="checkbox"],[role="radio"],[role="combobox"]')]
      .filter(visible).filter(element=>!name(element)).map(element=>({tag:element.tagName,id:element.id||null,role:element.getAttribute('role'),type:element.type||null,html:element.outerHTML.slice(0,240)}));
  });
  const assertNamed=async state=>assert.deepEqual(await findUnnamed(),[],`${state}: every visible interactive Editor control needs a usable accessible name`);
  await assertNamed('initial workspace');
  await page.locator('.more-actions > summary').click();
  await page.locator('#openCommandPalette').click();
  await assertNamed('command palette');
  await page.keyboard.press('Escape');
  await page.locator('#openWorkspaceAppearance').click();
  await assertNamed('workspace appearance dialog');
  assert.deepEqual(errors,[]);
});

test('the accessible command palette filters actions, runs the existing handler and restores focus',async t=>{
  const {page,editorWrites,errors}=await openEditor(t,{width:1366,height:900});
  const moreActions=page.locator('.more-actions > summary');
  await moreActions.click();
  const trigger=page.locator('#openCommandPalette');
  await trigger.click();
  const dialog=page.locator('#commandPaletteDialog');
  const search=page.locator('#commandPaletteSearch');
  assert.equal(await dialog.evaluate(element=>element.open),true,'the real modal dialog is open');
  assert.equal(await search.evaluate(element=>document.activeElement===element),true,'focus moves into the search field');
  assert.equal(await search.getAttribute('aria-controls'),'commandPaletteResults');
  assert.equal(await search.getAttribute('aria-expanded'),'true');
  await search.fill('retegek');
  await page.keyboard.press('ArrowDown');
  const layers=page.locator('#commandPaletteOption-layers');
  assert.equal(await layers.getAttribute('aria-selected'),'true','accent-insensitive search includes and keyboard navigation selects the matching Layers action');
  assert.equal(await layers.getAttribute('tabindex'),'-1','listbox options do not add extra Tab stops');
  assert.equal(await search.evaluate(element=>document.activeElement===element),true,'combobox focus stays in the search field while aria-activedescendant tracks the option');
  assert.equal(await search.getAttribute('aria-activedescendant'),'commandPaletteOption-layers');
  await page.keyboard.press('Enter');
  assert.equal(await dialog.evaluate(element=>element.open),false,'running an action dismisses the modal');
  assert.equal(await page.locator('#leftPanelLayers').isVisible(),true,'the existing Layers tab handler is invoked');
  assert.deepEqual(editorWrites,[],'opening/searching/running a panel action does not save or publish');

  const moreActionsSummary=page.locator('.more-actions > summary');
  if(!(await page.locator('.more-actions').evaluate(element=>element.open))) await moreActionsSummary.click();
  await trigger.click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(()=>{
    const trigger=document.querySelector('#openCommandPalette');
    const summary=trigger?.closest('details')?.querySelector(':scope > summary');
    return document.activeElement===trigger||document.activeElement===summary;
  }),true,'mouse launch dismissal returns focus to the visible trigger or its visible More actions summary');

  const shortcutFocus=page.locator('#save');
  await shortcutFocus.focus();
  const focusBeforeShortcut=await page.evaluate(()=>document.activeElement?.id);
  await page.keyboard.press('Control+k');
  assert.equal(await dialog.evaluate(element=>element.open),true,'Ctrl+K opens the palette without the mouse');
  await page.keyboard.press('Escape');
  assert.equal(await dialog.evaluate(element=>element.open),false,'Escape closes the palette');
  await page.waitForFunction(id=>document.activeElement?.id===id,focusBeforeShortcut,{timeout:1000});
  assert.equal(await page.evaluate(()=>document.activeElement?.id),focusBeforeShortcut,'dismissal restores focus to the element that had focus before Ctrl+K');
  assert.deepEqual(errors,[],'the palette keyboard lifecycle has no browser errors');
});

test('palette search never auto-saves or publishes and treats the query as plain text',async t=>{
  const {page,editorWrites,errors}=await openEditor(t,{width:390,height:850,isMobile:true,hasTouch:true});
  await page.keyboard.press('Control+k');
  const dialog=page.locator('#commandPaletteDialog');
  const search=page.locator('#commandPaletteSearch');
  assert.equal(await dialog.evaluate(element=>element.open),true,'the keyboard palette is available on touch viewports');
  await search.fill('Mentés');
  assert.equal(await page.locator('#commandPaletteOption-saveDraft').count(),1,'Save remains a separately named command');
  assert.equal(await page.locator('#commandPaletteOption-publishDraft').count(),1,'Publish remains a separately named command');
  assert.deepEqual(editorWrites,[],'finding Save and Publish does not execute either command');
  await search.fill('<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('#commandPaletteResults [role="option"]').count(),0,'an unmatched untrusted query creates no command options');
  assert.equal(await page.locator('#commandPaletteResults img').count(),0,'search input is never parsed as HTML');
  const box=await dialog.boundingBox();
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=850,'the modal remains inside the mobile viewport');
  const close=page.locator('#closeCommandPalette');
  const closeBox=await close.boundingBox();
  assert.ok(closeBox.width>=44&&closeBox.height>=44,`the mobile close control is a touch-sized target (${closeBox.width}x${closeBox.height})`);
  await page.keyboard.press('Escape');
  assert.deepEqual(editorWrites,[],'closing the palette still leaves the Page Model untouched');
  assert.deepEqual(errors,[],'mobile command palette produces no browser errors');
});

test('a command that becomes unavailable is disabled, cannot run by Enter or click, and is announced',async t=>{
  const {page,editorWrites,errors}=await openEditor(t,{width:1366,height:900});
  await page.keyboard.press('Control+k');
  const dialog=page.locator('#commandPaletteDialog');
  const search=page.locator('#commandPaletteSearch');
  const preview=page.locator('#preview');
  await search.fill('látogatói nézetben');
  const option=page.locator('#commandPaletteOption-preview');
  assert.equal(await option.getAttribute('aria-disabled'),'false','Preview is available when it first appears in the results');
  await page.evaluate(()=>{
    const control=document.querySelector('#preview');
    window.__commandPalettePreviewActivations=0;
    control.addEventListener('click',()=>window.__commandPalettePreviewActivations++);
    control.hidden=true;
  });
  await search.fill('látogatói nézetben ');
  assert.equal(await option.getAttribute('aria-disabled'),'true','the real command control is rechecked and the now-hidden command is disabled');
  assert.match(await page.locator('#commandPaletteStatus').textContent(),/most nem érhetők el/u,'the live status announces that the filtered commands are unavailable');

  await search.press('Enter');
  assert.equal(await dialog.evaluate(element=>element.open),true,'Enter does not dismiss the palette for a disabled option');
  assert.equal(await option.getAttribute('aria-disabled'),'true');
  assert.equal(await page.evaluate(()=>window.__commandPalettePreviewActivations),0,'Enter does not activate the hidden Preview control');

  await option.dispatchEvent('click');
  assert.equal(await dialog.evaluate(element=>element.open),true,'clicking an aria-disabled option leaves the palette open');
  assert.equal(await option.getAttribute('aria-disabled'),'true');
  assert.match(await page.locator('#commandPaletteStatus').textContent(),/most nem érhetők el/u,'the status continues to announce unavailable results after the rejected click');
  assert.equal(await page.evaluate(()=>window.__commandPalettePreviewActivations),0,'the rejected click never reaches the hidden Preview control');
  assert.deepEqual(editorWrites,[],'an unavailable command cannot save or publish');
  assert.deepEqual(errors,[],'stale command availability is rejected without a browser error');
  assert.equal(await preview.evaluate(element=>element.hidden),true,'the test exercised an unavailable real command control');
});

for(const width of [390,1366])test(`keyboard Pan scrolls only the focused canvas and never edits the page at ${width}px`,async t=>{
  const {page,editorWrites,errors}=await openEditor(t,{width,height:850,isMobile:width===390,hasTouch:width===390});
  const canvas=page.locator('#canvas'),pan=page.locator('#panTool');
  await page.evaluate(()=>{
    const viewport=document.querySelector('#canvas'),frame=viewport.querySelector('.page-canvas-frame');
    frame.style.width='2000px';frame.style.minHeight='1800px';viewport.scrollTo({left:200,top:200});
  });
  await pan.click();
  assert.equal(await pan.getAttribute('aria-pressed'),'true');
  assert.match(await canvas.getAttribute('aria-keyshortcuts'),/ArrowLeft.*Shift\+ArrowDown/u);
  assert.match(await canvas.getAttribute('aria-description'),/48.*160/u);
  await canvas.focus();
  const initial=await canvas.evaluate(element=>({left:element.scrollLeft,top:element.scrollTop}));
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(({left})=>document.querySelector('#canvas').scrollLeft===left+48,{left:initial.left});
  await page.keyboard.press('Shift+ArrowDown');
  await page.waitForFunction(({top})=>document.querySelector('#canvas').scrollTop===top+160,{top:initial.top});
  const moved=await canvas.evaluate(element=>({left:element.scrollLeft,top:element.scrollTop}));
  assert.deepEqual(moved,{left:initial.left+48,top:initial.top+160},'plain and shifted arrows move the viewport by their announced CSS-pixel steps');
  const node=page.locator('.page-canvas .node').first();
  const modelBefore=await node.getAttribute('style');

  await page.locator('#zoomIn').focus();
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await canvas.evaluate(element=>({left:element.scrollLeft,top:element.scrollTop})),moved,
    'arrows on another focused Editor control do not scroll the canvas');
  await page.locator('#selectTool').click();
  assert.equal(await pan.getAttribute('aria-pressed'),'false');
  assert.equal(await canvas.getAttribute('aria-keyshortcuts'),null,'select mode removes the Pan-only shortcut announcement');
  await canvas.focus();await page.keyboard.press('ArrowLeft');
  const afterSelectArrow=await canvas.evaluate(element=>({left:element.scrollLeft,top:element.scrollTop}));
  assert.ok(Math.abs(afterSelectArrow.left-moved.left)<48&&afterSelectArrow.top===moved.top,
    'leaving Pan mode removes its 48px horizontal and 160px vertical shortcut steps');
  assert.equal(await node.getAttribute('style'),modelBefore,'viewport panning and rejected shortcuts do not move or restyle a page element');
  assert.deepEqual(editorWrites,[],'keyboard panning never saves or publishes');
  assert.deepEqual(errors,[],'keyboard Pan works without browser errors');
});

test('mobile touch has a visible contextual explanation and a readable selected panel without hover',async t=>{
  const {page,editorWrites,errors}=await openEditor(t,{width:390,height:850,isMobile:true,hasTouch:true});
  assert.equal(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches),true,'the browser must exercise a real coarse-pointer media context');
  await page.locator('#editorMenu').tap();
  assert.equal(await page.locator('#editorMenu').getAttribute('data-editor-action'),'closeLeftPanel','touch help switches to the actual open-panel action');
  assert.equal(await page.locator('#mobileActionHelp').getAttribute('data-action'),'closeLeftPanel');
  assert.match(await page.locator('#mobileActionHelp').textContent(),/bezárása/u);
  const navigation=page.locator('#leftTabNavigation');
  await navigation.tap();
  assert.equal(await page.locator('#leftPanelNavigation').isVisible(),true);
  assert.match(await page.locator('#leftPanelNavigation .panel-subtitle').textContent(),/Szerkeszd a látogatóknak látható menü piszkozatát/u,
    'the selected mobile sheet says what the panel edits');

  await page.locator('#editorMenu').tap();
  const pan=page.locator('#panTool');
  await pan.tap();
  assert.match(EDITOR_ACTIONS.panTool.description,/nyilakat 48.*Shift\+nyíllal 160/u,
    'the touch-accessible action help also teaches keyboard viewport panning');
  assert.equal(await pan.getAttribute('data-editor-icon'),EDITOR_ACTIONS.panTool.icon);
  const help=page.locator('#mobileActionHelp');
  assert.equal(await help.isVisible(),true,'touch reveals an inline explanation without hover');
  assert.equal((await help.textContent()).replace(/\s+/gu,' ').trim(),`${EDITOR_ACTIONS.panTool.label}: ${EDITOR_ACTIONS.panTool.description}`);
  assert.equal(await page.locator('#editorActionTooltip').isVisible(),false,'mobile does not depend on a desktop hover bubble');
  const target=await pan.boundingBox();
  assert.ok(target.width>=44&&target.height>=44,'the pan control remains a practical touch target');
  assert.deepEqual(editorWrites,[],'opening panels and reading action help does not save, publish, or mutate the page');
  assert.deepEqual(errors,[],'the touch interaction produces no browser error');
});
