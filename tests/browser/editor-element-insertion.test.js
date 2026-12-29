import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,getPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {DEFAULT_SCHEDULE_CONFIG} from '../../public/editor-v2/core/schedule-schema.js';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import {resolveLayerDrop,resolveLayerMove} from '../../public/editor-v2/core/layer-drop.js';
import {getElementCapability} from '../../public/editor-v2/core/capability-matrix.js';

async function clickWithTargetDiagnostics(page,locator,{selector,text}){
  try{
    await locator.click();
  }catch(error){
    let diagnosticDetails='unavailable';
    try{
      const diagnostics=await page.evaluate(({selector,text})=>{
        const target=[...document.querySelectorAll(selector)].find(button=>button.textContent.includes(text));
        if(!target)return {targetFound:false};
        const rect=target.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
        const describe=element=>({tag:element.tagName.toLowerCase(),id:element.id||'',className:typeof element.className==='string'?element.className:'',text:(element.textContent||'').trim().slice(0,80)});
        const scrollParents=[];
        for(let parent=target.parentElement;parent;parent=parent.parentElement){
          const style=getComputedStyle(parent);
          if(/auto|scroll|overlay/.test(`${style.overflow} ${style.overflowY}`))scrollParents.push({element:describe(parent),scrollTop:parent.scrollTop,clientHeight:parent.clientHeight,scrollHeight:parent.scrollHeight});
        }
        return {
          target:describe(target),ariaExpanded:target.getAttribute('aria-expanded'),
          rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},
          viewport:{width:innerWidth,height:innerHeight},
          style:{display:getComputedStyle(target).display,visibility:getComputedStyle(target).visibility,pointerEvents:getComputedStyle(target).pointerEvents,position:getComputedStyle(target).position},
          scrollParents,
          hitStack:document.elementsFromPoint(x,y).slice(0,6).map(describe)
        };
      },{selector,text});
      diagnosticDetails=JSON.stringify(diagnostics);
    }catch(diagnosticError){
      diagnosticDetails=`unavailable: ${diagnosticError.message}`;
    }
    throw new Error(`${error.message}\nClick target diagnostics (${text}): ${diagnosticDetails}`,{cause:error});
  }
}

test('palette click diagnostics are failure-only and preserve the original interaction error',async()=>{
  let clicks=0,evaluations=0;
  const page={evaluate:async(_readTarget,args)=>{evaluations++;assert.deepEqual(args,{selector:'#elementList .element',text:'Adásrend'});return {hitStack:[]}}};
  await clickWithTargetDiagnostics(page,{click:async()=>{clicks++}},{selector:'#elementList .element',text:'Adásrend'});
  assert.equal(clicks,1);
  assert.equal(evaluations,0,'successful interactions do not run diagnostic page code');
  await assert.rejects(
    clickWithTargetDiagnostics(page,{click:async()=>{clicks++;throw new Error('pointer timeout')}},{selector:'#elementList .element',text:'Adásrend'}),
    error=>{
      assert.match(error.message,/Click target diagnostics \(Adásrend\): \{"hitStack":\[\]\}/);
      assert.equal(error.cause.message,'pointer timeout');
      return true;
    }
  );
  assert.equal(clicks,2,'the diagnostic path does not retry the click');
  assert.equal(evaluations,1,'one failure captures one diagnostic sample');
});

test('palette items are inserted beside the selected item in canvas flow and saved in that order',async t=>{
  const document=createDocument(),pageId=document.activePageId,rootId=document.pages[pageId].rootId;
  let draft=structuredClone(document),published=null,version=1;
  const posts=[],preferences=new Map(),root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'palette-test-user',email:'editor@example.test',displayName:'Editor',role:'admin'}}});
    if(url.pathname==='/api/admin/editor/preferences'){
      if(req.method==='GET')return json({ok:true,data:{version:1,paletteFavoriteTypes:preferences.get('palette-test-user')||[]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);if(Array.isArray(request.paletteFavoriteTypes))preferences.set('palette-test-user',request.paletteFavoriteTypes);
      return json({ok:true,data:{version:1,paletteFavoriteTypes:preferences.get('palette-test-user')||[]}});
    }
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:Boolean(published)}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:published?'published':null},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const asset=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(7000);
  const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await tab.locator('.node[data-node-id="'+rootId+'"] > .node-head').waitFor();
  await tab.waitForFunction(()=>document.querySelector('#elementList .element-favorite-toggle')?.disabled===false,'palette preferences bind to the signed-in user before editing');
  const rail=tab.locator('.tool-rail');
  assert.equal(await rail.getAttribute('role'),'tablist');
  for(const [key,panel] of [['pages','leftPanelPages'],['elements','leftPanelElements'],['layers','leftPanelLayers'],['schedule','leftPanelSchedule'],['navigation','leftPanelNavigation']]){
    const tabButton=rail.locator('[data-tab="'+key+'"]');
    assert.equal(await tabButton.getAttribute('role'),'tab');
    assert.equal(await tabButton.getAttribute('aria-controls'),panel);
    assert.equal(await tab.locator('#'+panel).getAttribute('aria-labelledby'),await tabButton.getAttribute('id'));
  }
  const pagesTab=rail.locator('[data-tab="pages"]'),elementsTab=rail.locator('[data-tab="elements"]'),navigationTab=rail.locator('[data-tab="navigation"]');
  assert.equal(await pagesTab.getAttribute('aria-selected'),'true');
  assert.equal(await pagesTab.getAttribute('tabindex'),'0');
  await pagesTab.focus();await pagesTab.press('ArrowDown');
  assert.equal(await elementsTab.getAttribute('aria-selected'),'true');
  assert.equal(await elementsTab.getAttribute('tabindex'),'0');
  await tab.waitForFunction(()=>document.activeElement?.id==='leftTabElements');
  assert.equal(await tab.locator('#leftPanelElements').isVisible(),true);
  await elementsTab.press('End');
  assert.equal(await navigationTab.getAttribute('aria-selected'),'true');
  await tab.waitForFunction(()=>document.activeElement?.id==='leftTabNavigation');
  assert.equal(await tab.locator('#leftPanelNavigation').isVisible(),true);
  await navigationTab.press('Home');
  assert.equal(await pagesTab.getAttribute('aria-selected'),'true');
  await tab.waitForFunction(()=>document.activeElement?.id==='leftTabPages');
  await tab.locator('.rail-btn[data-tab="elements"]').click();
  const paletteSearch=tab.locator('#elementSearch');
  const category=tab.locator('#elementCategory'),hidePlanned=tab.locator('#elementHidePlanned');
  await category.selectOption('Média');
  assert.equal(await tab.locator('#elementList .element-group-title').count(),1,'only the selected category is displayed');
  assert.equal(await tab.locator('#elementList .element-group-title').getAttribute('aria-expanded'),'true');
  assert.equal(await tab.locator('#elementList .element').count(),11);
  assert.match(await tab.locator('#elementFilterSummary').textContent(),/11 elem/);
  const lottie = tab.locator('#elementList [data-palette-add-type="lottie"]');
  assert.equal(await lottie.count(),1,'Lottie has its own media palette entry');
  assert.equal(await lottie.isEnabled(),true);
  const rive = tab.locator('#elementList [data-palette-add-type="rive"]');
  assert.equal(await rive.count(),1,'Rive has its own media palette entry');
  assert.equal(await rive.isEnabled(),true);
  await paletteSearch.fill('szoveg');assert.equal(await tab.locator('#elementList .element').count(),0,'search intersects category selection');
  await tab.locator('#clearElementFilters').click();assert.equal(await category.inputValue(),'all');assert.equal(await paletteSearch.inputValue(),'');
  await category.selectOption('Közvetítés és közösség');
  const followers=tab.locator('#elementList [data-palette-add-type="followers"]');
  assert.equal(await followers.count(),1);assert.equal(await followers.isEnabled(),true);
  assert.equal(await followers.locator('.element-capability').textContent(),'Részleges','an insertable but not fully accepted element must not look complete in the palette');
  // Followers gained a real canvas/public profile. The only remaining
  // standalone PLANNED node types are the eight contextual Form actions:
  // they are definition-level actions, not unfinished element placeholders.
  await hidePlanned.check();assert.equal(await followers.count(),1,'implemented followers stay discoverable when planned placeholders are hidden');
  assert.equal(await followers.isEnabled(),true,'filtering does not disable a real insertion');
  await category.selectOption('all');
  assert.equal(await tab.locator('#elementList .element-capability').filter({hasText:/^Tervezett$/}).count(),0,'the current palette shows no planned placeholders with the filter enabled');
  await hidePlanned.uncheck();
  const paletteCapabilities=await tab.locator('#elementList [data-palette-add-type]').evaluateAll(buttons=>buttons.map(button=>({
    type:button.dataset.paletteAddType,label:button.querySelector('.element-capability')?.textContent?.trim()||''
  })));
  assert.ok(paletteCapabilities.length>0,'the visible catalog includes actual element insertion controls');
  for(const entry of paletteCapabilities){
    const status=getElementCapability(entry.type).status;
    const expected=status==='PARTIAL'?'Részleges':status==='PLANNED'?'Tervezett':'Nem elérhető';
    assert.equal(entry.label,expected,entry.type+' must disclose its canonical '+status+' capability');
  }
  await category.selectOption('Űrlapok');
  const contextual=tab.locator('#elementList [data-contextual-form-type]');
  const types=await contextual.evaluateAll(buttons=>buttons.map(button=>button.dataset.contextualFormType));
  assert.deepEqual(types,['input','textarea','checkbox','radio','select','slider','file','submit'],'all contextual Form actions remain visible, rather than being hidden as unimplemented placeholders');
  for(const type of types){
    const button=tab.locator(`#elementList [data-contextual-form-type="${type}"]`);
    assert.equal(await button.locator('.element-capability').textContent(),'Feltétel szükséges');
    assert.equal(await button.isDisabled(),true,'a contextual action requires a selected bound Form');
  }
  await category.selectOption('library');assert.equal(await tab.locator('#editorBlockLibrary').count(),1);assert.equal(await tab.locator('#elementList .element').count(),0);
  await tab.locator('#clearElementFilters').click();assert.equal(await hidePlanned.isChecked(),false);assert.equal(posts.length,0,'catalog filters never write a page');
  await paletteSearch.fill('szoveg');
  const matchingTextGroup=tab.locator('.element-group-title').filter({hasText:'Szöveg'});
  assert.equal(await matchingTextGroup.getAttribute('aria-expanded'),'true','search should expand the group containing matches');
  assert.equal(await tab.locator('#elementList .element').filter({hasText:'Szöveg'}).count(),1,'unaccented Hungarian query should find Szöveg');
  assert.equal(await tab.locator('#elementList .element').filter({hasText:'Heading'}).count(),0,'search should hide non-matching elements');
  await paletteSearch.fill('image');
  assert.equal(await tab.locator('#elementList .element').filter({has:tab.locator('span').getByText('Kép',{exact:true})}).count(),1,'canonical English type locates the Hungarian image entry');
  await paletteSearch.fill('nyithato blokkok');
  assert.equal(await tab.locator('#elementList .element').filter({hasText:'Accordion'}).count(),1,'unaccented multi-word help-text search finds Accordion');
  assert.equal(await tab.locator('#elementList .element').count(),1,'all query words must match the same entry');
  await paletteSearch.fill('nincs-ilyen-oldalelem');
  assert.equal(await tab.locator('#elementList .element').count(),0,'a non-matching search shows no palette entries');
  assert.equal(await tab.locator('#elementList [role="status"]').textContent(),'Nincs találat a megadott keresésre.','an empty search result has a clear accessible status');
  await paletteSearch.fill('sajat komponens');
  assert.equal(await tab.locator('#editorPersistentComponentLibrary').count(),1,'a multiword Hungarian alias reveals the reusable component library');
  assert.equal(await tab.locator('#editorBlockLibrary').count(),1,'the same search reveals custom block actions');
  assert.equal(await tab.locator('[data-capture-editor-block="1"]').count(),1);
  assert.equal(await tab.locator('[data-insert-custom-block="1"]').count(),1);
  await paletteSearch.fill('komponens library');
  assert.equal(await tab.locator('#editorPersistentComponentLibrary').count(),1,'multiword mixed-language aliases remain searchable');
  await paletteSearch.fill('nincs-ilyen-komponens');
  assert.equal(await tab.locator('#editorPersistentComponentLibrary').count(),0,'unrelated search terms do not open the library');
  await paletteSearch.fill('szoveg');
  assert.equal(await tab.locator('#elementList [role="status"]').count(),0,'a matching search removes the empty result status');
  await paletteSearch.fill('divider');
  const dividerRow=tab.locator('.element-row').filter({has:tab.locator('.element').filter({hasText:'Divider'})});
  const dividerFavorite=dividerRow.locator('.element-favorite-toggle');
  assert.equal(await dividerFavorite.getAttribute('aria-pressed'),'false');
  const accountPreferenceSave=tab.waitForResponse(response=>response.url().includes('/api/admin/editor/preferences')&&response.request().method()==='PUT'&&Array.isArray(response.request().postDataJSON()?.paletteFavoriteTypes));
  await dividerFavorite.click();
  const accountPreferenceResponse=await accountPreferenceSave;
  assert.equal(accountPreferenceResponse.status(),200,'favorite changes are persisted through the authenticated account endpoint');
  const selectedDividerFavorite=tab.locator('.element-row').filter({has:tab.locator('.element').filter({hasText:'Divider'})}).locator('.element-favorite-toggle');
  assert.equal(await selectedDividerFavorite.getAttribute('aria-pressed'),'true');
  assert.equal(await selectedDividerFavorite.getAttribute('aria-label'),'Eltávolítás a kedvencekből: Divider');
  await paletteSearch.fill('');
  assert.equal(await tab.locator('.element-favorites-heading strong').textContent(),'Kedvencek');
  assert.equal(await tab.locator('.element-favorites .element-favorite-shortcut').getAttribute('aria-label'),'Vászonra helyezés: Divider');
  const favoriteStorage=await tab.evaluate(()=>JSON.parse(localStorage.getItem('sanci-editor-palette-favorites-v1:palette-test-user')));
  assert.deepEqual(favoriteStorage,{version:1,userId:'palette-test-user',types:['divider']},'favorites are stored under the authenticated user and outside the site Page Model');
  assert.equal(posts.length,0,'changing a workspace favorite does not Save or Publish site content');
  assert.deepEqual(preferences.get('palette-test-user'),['divider'],'the account preferences endpoint receives the update');
  await tab.evaluate(()=>localStorage.removeItem('sanci-editor-palette-favorites-v1:palette-test-user'));
  await tab.reload();
  await tab.locator('.node[data-node-id="'+rootId+'"] > .node-head').waitFor();
  await tab.waitForFunction(()=>document.querySelector('#elementList .element-favorite-toggle')?.disabled===false);
  assert.equal(await tab.locator('.element-favorites .element-favorite-shortcut').count(),1,'the signed-in user’s favorites survive Editor reload');
  assert.match(await tab.locator('#elementPaletteStatus').textContent(),/fiókodhoz (?:mentve|szinkronizálva)/,'the UI identifies account-backed preferences');
  await tab.locator('.rail-btn[data-tab="elements"]').click();
  await paletteSearch.fill('szoveg');
  assert.equal(await tab.locator('.element-favorites').count(),0,'search results do not duplicate favorite shortcuts');
  assert.equal(await tab.locator('#elementList .element').filter({hasText:'Szöveg'}).count(),1);
  assert.equal(posts.length,0);
  await paletteSearch.fill('');
  const textGroup=tab.locator('.element-group-title').filter({hasText:'Szöveg'});
  const groupBodyId=await textGroup.getAttribute('aria-controls');
  assert.ok(groupBodyId,'palette group disclosure should identify its controlled list');
  assert.equal(await textGroup.getAttribute('aria-expanded'),'false');
  assert.equal(await tab.locator('#'+groupBodyId).isVisible(),false);
  await textGroup.click();
  assert.equal(await textGroup.getAttribute('aria-expanded'),'true');
  assert.equal(await tab.locator('#'+groupBodyId).isVisible(),true);
  const textInfo=tab.locator('.element-row').filter({has:tab.locator('.element span').getByText('Szöveg',{exact:true})}).locator('.element-info');
  const descriptionId=await textInfo.getAttribute('aria-controls');
  assert.ok(descriptionId,'palette help disclosure should identify its description');
  assert.equal(await textInfo.getAttribute('aria-expanded'),'false');
  assert.equal(await tab.locator('#'+descriptionId).isVisible(),false);
  await textInfo.hover();
  assert.equal(await textInfo.getAttribute('aria-expanded'),'true','hovering the info control opens its description');
  assert.equal(await tab.locator('#'+descriptionId).isVisible(),true);
  assert.match(await tab.locator('#'+descriptionId).textContent(),/Inspector:/);
  await tab.mouse.move(0,0);
  assert.equal(await textInfo.getAttribute('aria-expanded'),'false','leaving the info control closes its description');
  assert.equal(await tab.locator('#'+descriptionId).isVisible(),false);
  await textInfo.focus();
  assert.equal(await textInfo.getAttribute('aria-expanded'),'true','keyboard focus also opens the description');
  await textInfo.evaluate(button=>button.blur());
  assert.equal(await textInfo.getAttribute('aria-expanded'),'false','leaving keyboard focus closes the description');
  const palette=tab.locator('#elementList .element');
  await palette.filter({hasText:'Szöveg'}).click();
  const rootNode=tab.locator('.page-canvas .node[data-node-id="'+rootId+'"]');
  const findChild=async type=>{const id=await tab.waitForFunction(({rootId,type})=>{const root=document.querySelector('.page-canvas .node[data-node-id="'+rootId+'"]');return [...(root?.children||[])].find(node=>node.matches('.node')&&node.querySelector(':scope > .node-head small')?.textContent===type)?.dataset.nodeId||false},{rootId,type});return tab.locator('.node[data-node-id="'+id+'"]')};
  const first=await findChild('text');const firstId=await first.getAttribute('data-node-id');
  assert.deepEqual(await tab.locator('#elementRecent [data-recent-type]').evaluateAll(nodes=>nodes.map(node=>node.dataset.recentType)),['text']);
  assert.match(await tab.locator('#elementRecent [data-recent-type="text"]').getAttribute('title'),/Beszúrás:/);
  await palette.filter({hasText:'Heading'}).click();
  const heading=await findChild('heading');const headingId=await heading.getAttribute('data-node-id');
  await first.click();
  await palette.filter({has:tab.locator('span').getByText('Link',{exact:true})}).click();
  const link=await findChild('link');const linkId=await link.getAttribute('data-node-id');
  assert.equal(await link.getAttribute('data-content-type'),'link','a new palette link immediately uses typed authored content');
  await tab.locator('.element-favorites .element-favorite-shortcut').filter({hasText:'Divider'}).click();
  const divider=await findChild('divider');const dividerId=await divider.getAttribute('data-node-id');
  assert.deepEqual(await tab.locator('#elementRecent [data-recent-type]').evaluateAll(nodes=>nodes.map(node=>node.dataset.recentType)),['divider','link','heading','text'],'recent types include favorite insertions, newest first');
  await paletteSearch.fill('divider');assert.equal(await tab.locator('#elementRecent').isVisible(),false,'recent shortcuts do not duplicate search results');
  await paletteSearch.fill('');assert.equal(await tab.locator('#elementRecent').isVisible(),true);
  await tab.locator('#elementRecent [data-recent-type="divider"]').click();
  assert.equal(await tab.locator('#elementRecent [data-recent-type="divider"]').count(),1,'repeat insertion deduplicates recent history');
  assert.equal(await tab.locator('#elementRecent [data-recent-type="divider"]').evaluate(el=>el===document.activeElement),true,'repeat insertion preserves keyboard focus');
  await tab.locator('#undo').click();
  await tab.locator('#elementRecent button').filter({hasText:'Törlés'}).click();assert.equal(await tab.locator('#elementRecent').isVisible(),false);
  assert.equal(posts.length,0,'recent shortcuts and clearing their list stay local until explicit Save');
  const canvasState=await tab.locator('.page-canvas .node[data-node-id="'+rootId+'"]').evaluate(el=>[...el.children].filter(child=>child.matches('.node')).map(child=>({id:child.dataset.nodeId,top:child.getBoundingClientRect().top,bottom:child.getBoundingClientRect().bottom})));
  assert.deepEqual(canvasState.map(item=>item.id),[firstId,linkId,dividerId,headingId],'favorite shortcuts insert beside the selected canvas item without changing the other nodes’ order');
  assert.ok(canvasState.every((item,index)=>index===0||canvasState[index-1].bottom<=item.top+1),'normal-flow elements should not overlap on the canvas');
  const assertDeviceSelection=async selected=>{
    for(const device of ['desktop','tablet','mobile']){
      const expected=String(device===selected);
      assert.equal(await tab.locator('.top-center [data-device="'+device+'"]').getAttribute('aria-pressed'),expected,'top preview control should expose '+device+' selection');
      assert.equal(await tab.locator('.canvas-device-btn[data-device="'+device+'"]').getAttribute('aria-pressed'),expected,'canvas preview control should expose '+device+' selection');
    }
  };
  assert.equal(await tab.locator('.top-center').getAttribute('role'),'group');
  assert.equal(await tab.locator('.top-center').getAttribute('aria-label'),'Előnézet képernyőméret szerint');
  assert.equal(await tab.locator('.canvas-devices').getAttribute('role'),'group');
  assert.equal(await tab.locator('.canvas-devices').getAttribute('aria-label'),'Előnézet képernyőméret szerint');
  const selectTool=tab.locator('#selectTool'),panTool=tab.locator('#panTool');
  assert.equal(await selectTool.getAttribute('aria-pressed'),'true');
  assert.equal(await panTool.getAttribute('aria-pressed'),'false');
  assert.equal(await selectTool.locator('xpath=..').getAttribute('role'),'group');
  assert.equal(await selectTool.locator('xpath=..').getAttribute('aria-label'),'Vászon eszközei');
  await panTool.click();
  assert.equal(await selectTool.getAttribute('aria-pressed'),'false');
  assert.equal(await panTool.getAttribute('aria-pressed'),'true');
  await selectTool.click();
  assert.equal(await selectTool.getAttribute('aria-pressed'),'true');
  assert.equal(await panTool.getAttribute('aria-pressed'),'false');
  await assertDeviceSelection('desktop');
  await tab.locator('.canvas-device-btn[data-device="mobile"]').click();
  await assertDeviceSelection('mobile');
  const mobileState=await rootNode.evaluate(el=>[...el.children].filter(child=>child.matches('.node')).map(child=>({id:child.dataset.nodeId,top:child.getBoundingClientRect().top,bottom:child.getBoundingClientRect().bottom})));
  assert.deepEqual(mobileState.map(item=>item.id),[firstId,linkId,dividerId,headingId]);
  assert.ok(mobileState.every((item,index)=>index===0||mobileState[index-1].bottom<=item.top+1),'normal-flow elements should not overlap in the mobile canvas');
  await tab.locator('#save').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1)?.publish,false,'Save keeps publishing separate');
  assert.deepEqual(draft.pages[pageId].nodes[rootId].children,[firstId,linkId,dividerId,headingId]);
  assert.equal(published,null);
  assert.equal(draft.pages[pageId].nodes[linkId].metadata.contentVersion,1);
  const writes=posts.length;await tab.locator('#publish').click();
  await tab.locator('[data-validation-kind="publication"]').waitFor();
  assert.match(await tab.locator('[data-validation-kind="publication"]').textContent(),/hivatkozási célt/);
  assert.equal(posts.length,writes,'the unresolved authored link stays repairable in a saved draft, not public');
  await tab.getByLabel('Hivatkozás',{exact:true}).fill('/p/test');await tab.getByLabel('Hivatkozás',{exact:true}).press('Tab');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  assert.equal(posts.at(-1)?.publish,true);assert.equal(published.pages[pageId].nodes[linkId].props.href,'/p/test');
  assert.deepEqual(errors,[]);
});

test('palette insertion beside a locked container preserves its locked subtree',async t=>{
  const seed=createEditorState(createDocument()),pageId=seed.document.activePageId,rootId=seed.document.pages[pageId].rootId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});
  const lockedId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:lockedId}});
  const headingId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:lockedId}});
  const textId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.BUTTON,parentId:lockedId}});
  const buttonId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.IMAGE,parentId:lockedId}});
  const imageId=seed.selection.primaryId;
  execute(seed,{type:'hierarchy.group',payload:{nodeIds:[headingId,textId]}});
  const groupId=seed.selection.primaryId;
  execute(seed,{type:'element.lock.set',payload:{nodeId:lockedId,locked:true}});
  let draft=structuredClone(seed.document),version=1;
  const posts=[],root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:false}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(7000);
  const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await tab.locator(`.node[data-node-id="${lockedId}"]`).waitFor();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const groupRow=tab.locator(`.layer-row[data-node-id="${groupId}"]`),buttonRow=tab.locator(`.layer-row[data-node-id="${buttonId}"]`),imageRow=tab.locator(`.layer-row[data-node-id="${imageId}"]`);
  const lockedRow=tab.locator(`.layer-row[data-node-id="${lockedId}"]`);await lockedRow.click();
  await tab.locator('#openInspector').click();
  const lockToggle=tab.locator('.inspector-lock-toggle');
  assert.equal(await lockToggle.isChecked(),true,'Inspector reflects the locked Page Model state');
  await lockToggle.uncheck();
  assert.equal(await lockedRow.evaluate(row=>row.classList.contains('locked')),false,'unlock updates the layer row immediately');
  assert.equal(await lockedRow.evaluate(row=>row.draggable),true,'unlock restores the drag affordance');
  await tab.locator('.inspector-lock-toggle').check();
  assert.equal(await lockedRow.evaluate(row=>row.classList.contains('locked')),true,'relocking persists in the current Editor model');
  assert.equal(await lockedRow.evaluate(row=>row.draggable),false,'relocking removes the drag affordance');
  assert.equal(await groupRow.evaluate(row=>row.draggable),false,'group rows under a locked parent cannot be dragged');
  await groupRow.click();
  assert.equal(await tab.locator('#ungroupSelection').isDisabled(),true,'a group inside a locked parent cannot be ungrouped');
  assert.equal(await buttonRow.evaluate(row=>row.draggable),false,'children of a locked parent cannot be dragged into or out of its fixed child list');
  await buttonRow.click();
  assert.equal(await tab.locator('.danger-action').isDisabled(),true,'a child cannot be deleted from a locked parent');
  await imageRow.click({modifiers:['Control']});
  assert.equal(await tab.locator('#groupSelection').isDisabled(),true,'siblings under a locked parent cannot be grouped');
  const dropAccepted=await buttonRow.evaluate((source,rootId)=>{
    const target=document.querySelector(`.layer-row[data-node-id="${rootId}"]`),dataTransfer=new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));
    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer});target.dispatchEvent(over);
    target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
    return over.defaultPrevented;
  },rootId);
  assert.equal(dropAccepted,false,'layer drag preview refuses to move a child out of a locked parent');
  await tab.locator(`.layer-row[data-node-id="${lockedId}"]`).click();
  await tab.locator('.rail-btn[data-tab="elements"]').click();
  await tab.locator('.element-group-title').filter({hasText:'Szöveg'}).click();
  await tab.locator('#elementList .element').filter({hasText:'Szöveg'}).click();
  await tab.waitForFunction(({rootId,lockedId})=>{
    const root=document.querySelector(`.page-canvas .node[data-node-id="${rootId}"]`);
    const locked=document.querySelector(`.node[data-node-id="${lockedId}"]`);
    return [...(root?.children||[])].filter(child=>child.matches('.node')).length===2&&[...(locked?.children||[])].filter(child=>child.matches('.node')).length===3;
  },{rootId,lockedId});
  const rootChildren=await tab.locator(`.page-canvas .node[data-node-id="${rootId}"]`).evaluate(el=>[...el.children].filter(child=>child.matches('.node')).map(child=>({id:child.dataset.nodeId,top:child.getBoundingClientRect().top,bottom:child.getBoundingClientRect().bottom})));
  const insertedId=rootChildren[1].id;
  assert.deepEqual(rootChildren.map(item=>item.id),[lockedId,insertedId]);
  assert.ok(rootChildren[0].bottom<=rootChildren[1].top+1,'new element must follow the locked section without overlapping it');
  assert.deepEqual(draft.pages[pageId].nodes[lockedId].children,[groupId,buttonId,imageId]);
  assert.deepEqual(draft.pages[pageId].nodes[groupId].children,[headingId,textId]);
  await tab.locator('#save').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1)?.publish,false,'adding beside a locked node remains a draft until explicit Publish');
  assert.deepEqual(draft.pages[pageId].nodes[rootId].children,[lockedId,insertedId]);
  assert.deepEqual(draft.pages[pageId].nodes[lockedId].children,[groupId,buttonId,imageId]);
  assert.deepEqual(draft.pages[pageId].nodes[groupId].children,[headingId,textId]);
  assert.deepEqual(errors,[]);
});

test('a nested locked ancestor disables descendant editing until the ancestor is unlocked',async t=>{
  const seed=createEditorState(createDocument()),pageId=seed.document.activePageId,rootId=seed.document.pages[pageId].rootId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const lockedId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:lockedId}});const innerId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:innerId}});const textId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const siblingId=seed.selection.primaryId;
  execute(seed,{type:'element.lock.set',payload:{nodeId:lockedId,locked:true}});
  let draft=structuredClone(seed.document),version=1;
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'locked-ancestor',title:'Locked ancestor',content:draft,revision:version,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft},revisions:[{id:'rev-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);draft=structuredClone(request.document);version++;
      return json({ok:true,data:{pageId,version,revisionId:'rev-'+version,published:false}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(7000);const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);await tab.locator(`.node[data-node-id="${textId}"]`).waitFor();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const outer=tab.locator(`.layer-row[data-node-id="${lockedId}"]`),inner=tab.locator(`.layer-row[data-node-id="${innerId}"]`),leaf=tab.locator(`.layer-row[data-node-id="${textId}"]`);
  const deniedLockedSource=await leaf.evaluate((row,targetId)=>{
    const target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`),dataTransfer=new DataTransfer();
    const start=new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer});row.dispatchEvent(start);
    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer});target.dispatchEvent(over);
    const preview=target.classList.contains('drag-over');target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
    return {startPrevented:start.defaultPrevented,overPrevented:over.defaultPrevented,preview};
  },siblingId);
  assert.deepEqual(deniedLockedSource,{startPrevented:true,overPrevented:false,preview:false},'desktop drag cannot start from a leaf beneath a locked ancestor');
  const deniedLockedTarget=await tab.locator(`.layer-row[data-node-id="${siblingId}"]`).evaluate((row,targetId)=>{
    const target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`),dataTransfer=new DataTransfer();
    row.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));
    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer});target.dispatchEvent(over);
    const preview=target.classList.contains('drag-over');target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
    return {overPrevented:over.defaultPrevented,preview,dropEffect:dataTransfer.dropEffect};
  },innerId);
  assert.deepEqual(deniedLockedTarget,{overPrevented:true,preview:false,dropEffect:'none'},'the workspace cancels the browser-native drop, while the layer rejects a locked destination without a preview or model change');
  assert.equal(draft.pages[pageId].nodes[textId].parentId,innerId,'desktop lock denials preserve the Page Model');
  assert.equal(await inner.evaluate(row=>row.draggable),false,'all descendants of a locked node are immovable');
  assert.equal(await leaf.evaluate(row=>row.draggable),false,'nested descendants inherit the locked state');
  assert.equal(await leaf.evaluate(row=>row.classList.contains('locked-ancestor')),true,'the layer tree identifies inherited lock state');
  assert.equal(await tab.locator(`.layer-visibility-toggle[data-node-id="${textId}"]`).isDisabled(),true,'visibility cannot be changed below a locked ancestor');
  assert.equal(await tab.locator(`.layer-rename[data-node-id="${textId}"]`).isDisabled(),true,'a descendant cannot be renamed below a locked ancestor');
  await leaf.click();await tab.locator('#openInspector').click();
  assert.match(await tab.locator('.inspector-locked-note').textContent(),/zárolt tároló része/i);
  assert.equal(await tab.getByRole('textbox',{name:'Elem neve',exact:true}).isDisabled(),true,'Inspector mutation controls are read-only');
  assert.equal(await tab.locator('.inspector-lock-toggle').isDisabled(),true,'a child cannot bypass its locked ancestor by changing its own lock');
  assert.equal(await tab.locator('.danger-action').isDisabled(),true,'a nested descendant cannot be deleted');
  assert.equal(await tab.locator(`.node[data-node-id="${textId}"] .canvas-edit-text`).count(),0,'Canvas editing affordances are hidden');
  if(!await tab.locator('#rightDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#openInspector').click();
  await tab.setViewportSize({width:390,height:844});
  if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const mobileDockLayout=await tab.evaluate(()=>({dockBottom:document.querySelector('#leftDock').getBoundingClientRect().bottom,backdropBottom:document.querySelector('#mobileBackdrop').getBoundingClientRect().bottom,toolbarTop:document.querySelector('.mobile-bottom-bar').getBoundingClientRect().top}));
  assert.ok(mobileDockLayout.dockBottom<=mobileDockLayout.toolbarTop-6,`the mobile layers drawer ends above the two-row action toolbar: ${JSON.stringify(mobileDockLayout)}`);
  assert.ok(mobileDockLayout.backdropBottom<=mobileDockLayout.toolbarTop-6,`the drawer backdrop does not cover the bottom toolbar: ${JSON.stringify(mobileDockLayout)}`);
  const touchDrop=(targetId,pointerId)=>leaf.evaluate(async(row,{targetId,pointerId})=>{
    const handle=row.querySelector('.layer-drag-handle'),target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`);
    target.scrollIntoView({block:'center',inline:'nearest'});
    const rowBox=row.getBoundingClientRect(),box=target.getBoundingClientRect();
    const point={x:box.x+box.width/2,y:box.y+box.height/2};
    handle.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId,clientX:rowBox.x+10,clientY:rowBox.y+10,bubbles:true,cancelable:true}));
    await new Promise(resolve=>setTimeout(resolve,500));
    handle.dispatchEvent(new PointerEvent('pointermove',{pointerType:'touch',pointerId,clientX:point.x,clientY:point.y,bubbles:true,cancelable:true}));
    const preview=target.classList.contains('mobile-drag-over');
    const hitId=document.elementFromPoint(point.x,point.y)?.closest('.layer-row')?.dataset.nodeId||null;
    handle.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',pointerId,clientX:point.x,clientY:point.y,bubbles:true,cancelable:true}));
    return {preview,hitId,targetId};
  },{targetId,pointerId});
  await tab.locator(`.layer-row[data-node-id="${siblingId}"]`).scrollIntoViewIfNeeded();
  const lockedTouchDrop=await touchDrop(siblingId,41);
  assert.equal(lockedTouchDrop.hitId,siblingId,`the locked-drop target is available for hit-testing: ${JSON.stringify(lockedTouchDrop)}`);
  assert.equal(lockedTouchDrop.preview,false,`mobile long-press cannot start a reparent from beneath a locked ancestor: ${JSON.stringify(lockedTouchDrop)}`);
  assert.equal(await tab.locator(`.page-canvas .node[data-node-id="${innerId}"] > .node[data-node-id="${textId}"]`).count(),1,'a denied touch drag leaves the locked child in place');
  assert.equal(draft.pages[pageId].nodes[textId].parentId,innerId,'a denied touch drag does not alter the persisted Page Model');
  await tab.setViewportSize({width:1366,height:900});
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await tab.locator('.rail-btn[data-tab="elements"]').click();await tab.locator('.element-group-title').filter({hasText:'Szöveg'}).click();await tab.locator('#elementList .element').filter({hasText:'Szöveg'}).click();
  const rootChildren=await tab.locator(`.page-canvas .node[data-node-id="${rootId}"]`).evaluate(root=>[...root.children].filter(child=>child.matches('.node')).map(child=>child.dataset.nodeId));
  assert.equal(rootChildren.length,3,'the palette inserts beside the complete locked ancestor subtree without disturbing its sibling');assert.equal(rootChildren[0],lockedId);assert.ok(rootChildren.includes(siblingId),'the pre-existing sibling remains a root child');
  assert.deepEqual(draft.pages[pageId].nodes[lockedId].children,[innerId],'palette insertion preserves all descendants of the locked ancestor');
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await outer.click();
  if(await tab.locator('#rightDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#openInspector').click();
  assert.equal(await tab.locator('.inspector-lock-toggle').isDisabled(),false,'the ancestor can be unlocked directly');
  await tab.locator('.inspector-lock-toggle').uncheck();
  assert.equal(await leaf.evaluate(row=>row.draggable),true,'unlocking the ancestor restores descendant hierarchy actions');
  assert.equal(await leaf.evaluate(row=>row.classList.contains('locked-ancestor')),false);
  assert.equal(await tab.locator(`.layer-visibility-toggle[data-node-id="${textId}"]`).isDisabled(),false,'unlocking the ancestor restores descendant visibility actions');
  assert.equal(await tab.locator(`.layer-rename[data-node-id="${textId}"]`).isDisabled(),false,'unlocking the ancestor restores descendant rename actions');
  if(!await tab.locator('#rightDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#openInspector').click();
  await tab.setViewportSize({width:390,height:844});
  if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await tab.locator(`.layer-row[data-node-id="${siblingId}"]`).scrollIntoViewIfNeeded();
  const unlockedTouchDrop=await touchDrop(siblingId,42);
  assert.equal(unlockedTouchDrop.hitId,siblingId,`the unlocked drop target remains available for hit-testing: ${JSON.stringify(unlockedTouchDrop)}`);
  assert.equal(unlockedTouchDrop.preview,true,`unlocking the ancestor restores mobile long-press reparenting: ${JSON.stringify(unlockedTouchDrop)}`);
  const nestedUnderSibling=()=>tab.locator(`.page-canvas .node[data-node-id="${siblingId}"] > .node[data-node-id="${textId}"]`);
  await tab.waitForFunction(({siblingId,textId})=>document.querySelector(`.page-canvas .node[data-node-id="${siblingId}"] > .node[data-node-id="${textId}"]`)!==null,{siblingId,textId});
  assert.equal(await nestedUnderSibling().count(),1,'touch reparent updates the Canvas after unlock');
  assert.equal(draft.pages[pageId].nodes[textId].parentId,innerId,'the successful touch reparent remains an unsaved draft');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[textId].parentId,siblingId,'Save persists the authorized touch reparent');
  await tab.keyboard.press('Control+z');
  await tab.waitForFunction(({innerId,textId})=>document.querySelector(`.page-canvas .node[data-node-id="${innerId}"] > .node[data-node-id="${textId}"]`)!==null,{innerId,textId});
  assert.equal(draft.pages[pageId].nodes[textId].parentId,siblingId,'Undo after Save changes only the editor draft');
  assert.deepEqual(errors,[]);
});

test('layer visibility control follows the responsive command and keeps Save separate from Publish',async t=>{
  const seed=createEditorState(createDocument()),pageId=seed.document.activePageId,rootId=seed.document.pages[pageId].rootId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const sectionId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:sectionId}});const textId=seed.selection.primaryId;
  let draft=structuredClone(seed.document),published=structuredClone(seed.document),version=1;
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'visibility',title:'Visibility',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'rev-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'rev-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'visibility',title:'Visibility',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+(url.pathname==='/p/visibility'?'/visual-page.html':url.pathname));if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(7000);const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  const publicMobile=await browser.newPage({viewport:{width:390,height:844}}),publicDesktop=await browser.newPage({viewport:{width:1366,height:900}});
  for(const page of [publicMobile,publicDesktop]){page.setDefaultTimeout(7000);page.on('pageerror',error=>errors.push(error.message));await page.goto(`http://127.0.0.1:${server.address().port}/p/visibility`);await page.locator(`.visual-editor-node[data-node-id="${sectionId}"]`).waitFor()}
  const publicNode=page=>page.locator(`.visual-editor-node[data-node-id="${sectionId}"]`),publicDisplay=page=>publicNode(page).evaluate(node=>getComputedStyle(node).display);
  assert.notEqual(await publicDisplay(publicMobile),'none','published layer is visible on mobile before the draft change');
  assert.notEqual(await publicDisplay(publicDesktop),'none','published layer is visible on desktop before the draft change');
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);await tab.locator(`.node[data-node-id="${sectionId}"]`).waitFor();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const toggle=tab.locator(`.layer-visibility-toggle[data-node-id="${sectionId}"]`);
  assert.equal(await toggle.getAttribute('data-device'),'desktop');assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await tab.locator('.canvas-device-btn[data-device="mobile"]').click();
  const mobileToggle=tab.locator(`.layer-visibility-toggle[data-node-id="${sectionId}"]`);
  assert.equal(await mobileToggle.getAttribute('data-device'),'mobile');await mobileToggle.click();
  assert.equal(await tab.locator(`.node[data-node-id="${sectionId}"]`).getAttribute('data-visibility'),'hidden');
  assert.equal(draft.pages[pageId].nodes[sectionId].visibility.mobile,true,'visibility remains unsaved before Save');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[sectionId].visibility.mobile,false);assert.equal(published.pages[pageId].nodes[sectionId].visibility.mobile,true,'Save keeps public output unchanged');
  assert.notEqual(await publicDisplay(publicMobile),'none','Save does not hide the published mobile layer');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  assert.equal(published.pages[pageId].nodes[sectionId].visibility.mobile,false,'explicit Publish publishes the mobile hide');
  await publicMobile.reload();await publicMobile.locator('#page-title').waitFor();
  await publicDesktop.reload();await publicDesktop.locator(`.visual-editor-node[data-node-id="${sectionId}"]`).waitFor();
  assert.equal(await publicNode(publicMobile).count(),0,'published mobile visibility removes the hidden layer from the public renderer');
  assert.notEqual(await publicDisplay(publicDesktop),'none','publishing a mobile override preserves desktop visibility');
  await tab.locator(`.layer-visibility-toggle[data-node-id="${sectionId}"]`).click();
  assert.equal(draft.pages[pageId].nodes[sectionId].visibility.mobile,false,'showing the layer remains a draft until Save');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[sectionId].visibility.mobile,true,'Save stores the shown draft');
  assert.equal(published.pages[pageId].nodes[sectionId].visibility.mobile,false,'Save keeps the published mobile hide');
  await publicMobile.reload();await publicMobile.locator('#page-title').waitFor();
  assert.equal(await publicNode(publicMobile).count(),0,'the public renderer remains hidden until the separate Publish');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  assert.equal(published.pages[pageId].nodes[sectionId].visibility.mobile,true,'explicit Publish publishes the shown state');
  await publicMobile.reload();await publicMobile.locator(`.visual-editor-node[data-node-id="${sectionId}"]`).waitFor();
  assert.notEqual(await publicDisplay(publicMobile),'none','the public renderer restores the layer after explicit Publish');
  assert.deepEqual(errors,[]);
});

test('locked-anchor positional fixture must cross the actual undo-restored sibling order; repeating it is a true no-op',()=>{
 const state=createEditorState(createDocument()),p=()=>getPage(state.document),root=p().rootId;
 execute(state,{type:'element.add',payload:{type:'section',parentId:root}});const section=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root}});const text=state.selection.primaryId;
 execute(state,resolveLayerMove(p(),text,'up'));
 assert.deepEqual(p().nodes[root].children,[text,section]);
 execute(state,resolveLayerDrop(p(),text,section,'inside'));
 execute(state,resolveLayerDrop(p(),text,section,'before'));
 execute(state,{type:'history.undo'});assert.equal(p().nodes[text].parentId,section);
 execute(state,{type:'history.undo'});assert.deepEqual(p().nodes[root].children,[text,section]);
 execute(state,resolveLayerMove(p(),text,'down'));
 assert.deepEqual(p().nodes[root].children,[section,text]);
 execute(state,{type:'element.lock.set',payload:{nodeId:section,locked:true}});
 assert.equal(resolveLayerDrop(p(),text,section,'inside'),null);
 const crossing=resolveLayerDrop(p(),text,section,'before');
 assert.deepEqual(crossing,{type:'hierarchy.reorder',payload:{nodeId:text,index:0}});
 execute(state,crossing);
 assert.equal(resolveLayerDrop(p(),text,section,'before'),null);
 assert.equal(p().nodes[section].locked,true);
 execute(state,{type:'history.undo'});assert.deepEqual(p().nodes[root].children,[section,text]);
 execute(state,{type:'history.undo'});assert.equal(p().nodes[section].locked,false);
});

test('Layers hierarchy reparent works with desktop drag and touch long-press, with history parity',async t=>{
  const seed=createEditorState(createDocument()),pageId=seed.document.activePageId,rootId=seed.document.pages[pageId].rootId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});const sectionId=seed.selection.primaryId;
  execute(seed,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:rootId}});const textId=seed.selection.primaryId;
  let draft=structuredClone(seed.document),published=structuredClone(seed.document),writes=[],version=1;
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'hierarchy',title:'Hierarchy',content:draft,revision:version,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft},revisions:[{id:'rev-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);if(request.publish)published=structuredClone(request.document);version++;
      return json({ok:true,data:{pageId,version,revisionId:'rev-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'hierarchy',title:'Hierarchy',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const tab=await browser.newPage({viewport:{width:1366,height:900}});tab.setDefaultTimeout(7000);const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);await tab.locator(`.node[data-node-id="${textId}"]`).waitFor();
  await tab.locator('.rail-btn[data-tab="layers"]').click();await tab.locator(`.layer-row[data-node-id="${textId}"]`).waitFor();
  const source=tab.locator(`.layer-row[data-node-id="${textId}"]`),target=tab.locator(`.layer-row[data-node-id="${sectionId}"]`);
  const tree=tab.locator('#layersTree'),rootRow=tab.locator(`.layer-row[data-node-id="${rootId}"]`);
  assert.equal(await tree.getAttribute('role'),'tree','Layers exposes a semantic tree widget');
  assert.equal(await tree.getAttribute('aria-multiselectable'),'true','tree semantics reflect supported multi-selection');
  assert.equal(await rootRow.getAttribute('role'),'treeitem');assert.equal(await rootRow.getAttribute('aria-level'),'1');
  assert.equal(await rootRow.getAttribute('aria-posinset'),'1');assert.equal(await rootRow.getAttribute('aria-setsize'),'1');
  assert.equal(await rootRow.getAttribute('aria-expanded'),'true','the root layer exposes its expanded state');
  assert.deepEqual(await tab.locator('#layersTree .layer-entry').evaluateAll(entries=>entries.filter(entry=>entry.dataset.parentId).map(entry=>({id:entry.dataset.nodeId,parentId:entry.dataset.parentId}))),[
    {id:sectionId,parentId:rootId},{id:textId,parentId:rootId}
  ],'the flat, bounded tree keeps direct parent relationships in its visible rows');
  assert.equal(await target.getAttribute('aria-level'),'2');assert.equal(await target.getAttribute('aria-posinset'),'1');
  assert.equal(await source.getAttribute('aria-level'),'2');assert.equal(await source.getAttribute('aria-posinset'),'2');
  assert.equal(await source.getAttribute('aria-setsize'),'2');
  assert.equal(await source.getAttribute('aria-selected'),'false');assert.equal(await source.getAttribute('aria-pressed'),null,'tree selection is not exposed as a toggle-button state');
  assert.match(await source.getAttribute('aria-keyshortcuts'),/ArrowLeft ArrowRight Home End/,'the row advertises hierarchy and first/last navigation keys');
  assert.match(await source.getAttribute('aria-description'),/Home\/End: első\/utolsó látható réteg/,'assistive technology receives a concise first/last navigation instruction');
  await source.focus();await tab.keyboard.press('Home');assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),rootId,'Home focuses the first visible treeitem');
  await tab.keyboard.press('End');assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),textId,'End focuses the last visible treeitem');
  await rootRow.focus();await tab.keyboard.press('ArrowLeft');
  assert.equal(await rootRow.getAttribute('aria-expanded'),'false','Left collapses an expanded row');assert.equal(await target.count(),0,'collapsed descendants leave the mounted flat tree window');
  assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),rootId,'collapse retains focus on the parent treeitem');
  await tab.keyboard.press('ArrowDown');assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),rootId,'arrow navigation does not move focus into a hidden descendant');
  await tab.keyboard.press('ArrowRight');assert.equal(await rootRow.getAttribute('aria-expanded'),'true','Right expands a collapsed row');
  assert.equal(await target.isVisible(),true,'expansion restores the child row');
  await rootRow.locator('.layer-caret').click();assert.equal(await rootRow.getAttribute('aria-expanded'),'false','the visible disclosure affordance also collapses a group');
  await rootRow.locator('.layer-caret').click();assert.equal(await rootRow.getAttribute('aria-expanded'),'true','the visible disclosure affordance reopens the group');
  await source.click();
  const rowOrder=()=>tab.locator('#layersTree .layer-row').evaluateAll(rows=>rows.map(row=>row.dataset.nodeId));
  const dragHandle=source.locator('.layer-drag-handle');
  const sourceHandle=await dragHandle.boundingBox(),targetBox=await target.boundingBox();
  assert.ok(sourceHandle&&targetBox,'desktop pointer drag handles are visible');
  await tab.mouse.move(sourceHandle.x+sourceHandle.width/2,sourceHandle.y+sourceHandle.height/2);
  await tab.mouse.down();
  await tab.mouse.move(targetBox.x+targetBox.width/2,targetBox.y+2,{steps:8});
  await tab.mouse.up();
  await tab.waitForFunction(({textId,sectionId})=>{
    const text=document.querySelector(`.layer-row[data-node-id="${textId}"]`),section=document.querySelector(`.layer-row[data-node-id="${sectionId}"]`);
    return text?.getAttribute('aria-posinset')==='1'&&section?.getAttribute('aria-posinset')==='2';
  },{textId,sectionId});
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'native desktop pointer movement reorders through the canonical hierarchy command');
  const movedSource=tab.locator(`.layer-row[data-node-id="${textId}"]`),movedTarget=tab.locator(`.layer-row[data-node-id="${sectionId}"]`);
  const movedHandle=await movedSource.locator('.layer-drag-handle').boundingBox(),movedTargetBox=await movedTarget.boundingBox();
  await tab.mouse.move(movedHandle.x+movedHandle.width/2,movedHandle.y+movedHandle.height/2);
  await tab.mouse.down();await tab.mouse.move(movedTargetBox.x+movedTargetBox.width/2,movedTargetBox.y+movedTargetBox.height-2,{steps:8});await tab.mouse.up();
  await tab.waitForFunction(({textId,sectionId})=>{
    const text=document.querySelector(`.layer-row[data-node-id="${textId}"]`),section=document.querySelector(`.layer-row[data-node-id="${sectionId}"]`);
    return text?.getAttribute('aria-posinset')==='2'&&section?.getAttribute('aria-posinset')==='1';
  },{textId,sectionId});
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[sectionId,textId],'a second drop restores the original order and leaves the document consistent');
  assert.match(await source.getAttribute('aria-keyshortcuts'),/Alt\+ArrowUp Alt\+ArrowDown/,'the Layer row advertises keyboard reorder shortcuts');
  assert.match(await source.getAttribute('aria-description'),/Alt\+fel\/le.*átrendezése/,'the accessible description explains keyboard reorder');
  assert.equal(await tab.locator('#moveLayerUp').isDisabled(),false,'selected sibling can move up');
  assert.equal(await tab.locator('#moveLayerDown').isDisabled(),true,'last sibling cannot move down');
  assert.equal(await tab.locator('#indentLayer').isDisabled(),false,'compatible previous sibling can contain the selected layer');
  assert.equal(await tab.locator('#outdentLayer').isDisabled(),true,'root-level layer cannot be outdented');
  const originalIndent=await source.evaluate(row=>row.style.paddingLeft);
  await tab.locator('#indentLayer').click();assert.notEqual(await source.evaluate(row=>row.style.paddingLeft),originalIndent,'keyboard-accessible layer action nests into previous container');
  assert.equal(await source.getAttribute('aria-level'),'3','tree depth updates when a layer is reparented');
  assert.equal(await source.evaluate(row=>row.closest('.layer-entry')?.dataset.parentId),sectionId,'the flattened tree row records its new parent after reparenting');
  assert.equal(await tab.locator('#outdentLayer').isDisabled(),false,'nested layer can be outdented');
  await target.focus();await tab.keyboard.press('ArrowLeft');
  assert.equal(await target.getAttribute('aria-expanded'),'false','nested treeitems expose a collapsed state');assert.equal(await source.count(),0,'collapsed descendants leave the mounted flat tree window');
  await tab.keyboard.press('ArrowDown');assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),sectionId,'keyboard navigation skips hidden nested descendants');
  await tab.keyboard.press('ArrowRight');assert.equal(await target.getAttribute('aria-expanded'),'true','Right reopens the nested group');
  assert.equal(await source.isVisible(),true);assert.equal(await source.getAttribute('aria-level'),'3','reopening preserves the nested level');
  await tab.locator('#outdentLayer').click();assert.equal(await source.evaluate(row=>row.style.paddingLeft),originalIndent,'outdent restores the root-level hierarchy');
  await source.focus();await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'move up reorders siblings through the canonical command');
  assert.equal(await tab.evaluate(()=>document.activeElement?.dataset.nodeId),textId,'keyboard reorder restores focus to the moved layer row');
  assert.equal(await tab.locator('#saveStatus').textContent(),'Rétegsorrend frissítve — mentés szükséges');
  assert.deepEqual(writes,[],'keyboard reorder changes only the unsaved Page Model draft');
  assert.deepEqual(published.pages[pageId].nodes[rootId].children,[sectionId,textId],'reorder does not publish automatically');
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'a boundary reorder is safely a no-op');
  await source.focus();await tab.keyboard.press('Shift+ArrowDown');
  assert.equal(await source.getAttribute('aria-selected'),'true');assert.equal(await target.getAttribute('aria-selected'),'true','range selection remains available alongside reorder');
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'a multi-selection cannot be reordered as if it were a single layer');
  assert.equal(await tab.locator('#saveStatus').textContent(),'Réteg-átrendezéshez pontosan egy elemet jelölj ki.');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false,'Save persists the reordered draft only');
  assert.deepEqual(draft.pages[pageId].nodes[rootId].children,[textId,sectionId]);
  assert.deepEqual(published.pages[pageId].nodes[rootId].children,[sectionId,textId],'Save leaves the published order unchanged');
  await tab.reload();await tab.locator('.rail-btn[data-tab="layers"]').click();await tab.locator(`.layer-row[data-node-id="${textId}"]`).waitFor();
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'draft reload preserves keyboard reorder');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true,'Publish is a separate explicit operation');
  assert.deepEqual(published.pages[pageId].nodes[rootId].children,[textId,sectionId]);
  await source.click();await tab.locator('#moveLayerDown').click();assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[sectionId,textId],'the explicit move-down action remains functional');
  await tab.locator('#moveLayerUp').click();assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'the explicit move-up action restores order');
  await tab.locator('#undo').click();await tab.locator('#redo').click();
  const desktopDrop=await source.evaluate((row,{targetId})=>{
    const target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`),dataTransfer=new DataTransfer();
    row.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));
    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer});target.dispatchEvent(over);
    target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));return over.defaultPrevented;
  },{targetId:sectionId});
  assert.equal(desktopDrop,true,'desktop drag accepts a valid reparent destination');
  const nestedText=()=>tab.locator(`.page-canvas .node[data-node-id="${sectionId}"] > .node[data-node-id="${textId}"]`);
  await tab.waitForFunction(({sectionId,textId})=>document.querySelector(`.page-canvas .node[data-node-id="${sectionId}"] > .node[data-node-id="${textId}"]`)!==null,{sectionId,textId});
  assert.equal(await nestedText().count(),1,'desktop drag reparents in the Canvas');
  await tab.locator('#undo').click();assert.equal(await nestedText().count(),0,'Undo restores the original sibling relationship');
  assert.equal(await tab.locator(`.page-canvas .node[data-node-id="${rootId}"] > .node[data-node-id="${textId}"]`).count(),1);
  await tab.locator('#redo').click();assert.equal(await nestedText().count(),1,'Redo reapplies the reparent');
  const positionalDrop=async (from,to,ratio)=>tab.locator(`.layer-row[data-node-id="${from}"]`).evaluate((row,{to,ratio})=>{
    const destination=document.querySelector(`.layer-row[data-node-id="${to}"]`),dataTransfer=new DataTransfer();
    const box=destination.getBoundingClientRect(),clientY=box.top+box.height*ratio;
    row.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer}));
    destination.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer,clientY}));
    const preview=destination.dataset.layerDrop??null;
    destination.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer,clientY}));
    return {preview,remaining:document.querySelectorAll('.layer-row[data-layer-drop]').length};
  },{to,ratio});
  assert.deepEqual(await positionalDrop(sectionId,textId,.5),{preview:null,remaining:0},'dropping an ancestor onto its descendant does not create a cycle or marker');
  assert.equal(await nestedText().count(),1);
  assert.deepEqual(await positionalDrop(textId,sectionId,.1),{preview:'before',remaining:0},'the upper edge moves the item to the target’s sibling list');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId]);
  assert.equal(await nestedText().count(),0);
  const writesBeforeLeafDrop=writes.length;
  assert.deepEqual(await positionalDrop(sectionId,textId,.5),{preview:'before',remaining:0},'a leaf offers a sibling reorder instead of an invalid inside target');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[sectionId,textId],'dropping on a non-container never nests a child in it');
  await tab.locator('#undo').click();
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'Undo restores the original order after the safe sibling interpretation');
  assert.equal(writes.length,writesBeforeLeafDrop,'the leaf drop and its undo send no Save or Publish request');
  assert.deepEqual(writes.map(r=>r.publish),[false,true],'positional drops never save or publish implicitly');
  await tab.locator('#undo').click();assert.equal(await nestedText().count(),1,'positional drop is undone in one step');

  await tab.locator('#undo').click();
  // The earlier keyboard Save/Publish established [text, section]. Undoing
  // both drag operations restores exactly that order, so dropping text before
  // section would be a no-op, not a test of moving across a locked anchor.
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId],'undo restores the previously published sibling order');
  await source.click();await tab.locator('#moveLayerDown').click();
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[sectionId,textId],'establish a genuine crossing move before locking the anchor');
  // Positional placement relative to a locked sibling must match the keyboard
  // reorder policy: moving before/after is safe; nesting into it is not.
  const lock=tab.locator(`.layer-lock-toggle[data-node-id="${sectionId}"]`);
  await lock.click();
  assert.equal(await target.evaluate(row=>row.draggable),false);
  assert.deepEqual(await positionalDrop(textId,sectionId,.5),{preview:null,remaining:0},'the lock prevents insertion into the container');
  assert.deepEqual(await positionalDrop(textId,sectionId,.1),{preview:'before',remaining:0},'the locked row can still anchor a sibling reorder');
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[textId,sectionId]);
  assert.deepEqual(await positionalDrop(textId,sectionId,.1),{preview:null,remaining:0},'the same locked-anchor drop is now a no-op with no preview or history entry');
  assert.equal(await target.evaluate(row=>row.draggable),false,'the positional move never changes the lock');
  assert.deepEqual(writes.map(r=>r.publish),[false,true],'locked-anchor reorder also stays in the draft');
  await tab.locator('#undo').click();
  assert.deepEqual((await rowOrder()).filter(id=>id!==rootId),[sectionId,textId]);
  await tab.locator('#undo').click();
  assert.equal(await target.evaluate(row=>row.draggable),true);
  await tab.setViewportSize({width:390,height:844});
  if(await tab.locator('#leftDock').evaluate(panel=>panel.classList.contains('closed')))await tab.locator('#editorMenu').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  assert.equal(await source.isVisible(),true,JSON.stringify(await tab.evaluate(()=>({left:document.querySelector('#leftDock')?.className,layerTab:[...document.querySelectorAll('.rail-btn')].find(b=>b.dataset.tab==='layers')?.className,content:document.querySelector('[data-content="layers"]')?.className,workspace:document.querySelector('.workspace')?.className,hidden:document.querySelector('.layer-row')?.getAttribute('hidden')}))));
  assert.equal(await target.isVisible(),true,JSON.stringify(await target.evaluate(row=>({cls:row.className,style:row.getAttribute('style'),rect:row.getBoundingClientRect().toJSON(),parent:row.parentElement?.outerHTML.slice(0,1000)}))));
  // The responsive action layout can require scrolling before touching a layer.
  // Both source and destination must be physically reachable in the drawer.
  await target.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  assert.equal(await target.evaluate(row=>{const box=row.getBoundingClientRect();return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('.layer-row')===row}),true,'destination must be physically touchable inside the scrolled drawer');
  // Moving over a legal destination and lifting outside the drawer must not
  // apply that old preview. A different finger must not finish the drag either.
  const cancelledRelease=await source.evaluate(async(row,{targetId})=>{
    const handle=row.querySelector('.layer-drag-handle'),target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`),box=target.getBoundingClientRect();
    const send=(type,pointerId,x,y)=>handle.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    const from=row.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2;
    send('pointerdown',42,from.x+10,from.y+10);
    await new Promise(resolve=>setTimeout(resolve,500));
    send('pointermove',42,x,y);
    const preview=target.dataset.layerDrop;
    send('pointerup',43,x,y);
    const afterOtherFinger=target.dataset.layerDrop;
    send('pointerup',42,x,-10);
    return {preview,afterOtherFinger,remaining:document.querySelectorAll('.layer-row[data-layer-drop]').length};
  },{targetId:sectionId});
  assert.deepEqual(cancelledRelease,{preview:'inside',afterOtherFinger:'inside',remaining:0});
  assert.equal(await nestedText().count(),0,'release outside the tree cancels the last valid preview');

  const mobileDrop=await source.evaluate(async(row,{targetId})=>{
    const handle=row.querySelector('.layer-drag-handle'),target=document.querySelector(`.layer-row[data-node-id="${targetId}"]`),box=target.getBoundingClientRect();
    const down=new PointerEvent('pointerdown',{pointerType:'touch',pointerId:41,clientX:row.getBoundingClientRect().x+10,clientY:row.getBoundingClientRect().y+10,bubbles:true,cancelable:true});handle.dispatchEvent(down);
    await new Promise(resolve=>setTimeout(resolve,500));
    const x=box.x+box.width/2,y=box.y+box.height/2;
    handle.dispatchEvent(new PointerEvent('pointermove',{pointerType:'touch',pointerId:41,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    const preview=target.classList.contains('mobile-drag-over');
    handle.dispatchEvent(new PointerEvent('pointerup',{pointerType:'touch',pointerId:41,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    return preview;
  },{targetId:sectionId});
  assert.equal(mobileDrop,true,'touch long-press previews a valid destination and commits on release');
  assert.equal(await nestedText().count(),1,'touch reparent updates the Canvas');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.deepEqual(draft.pages[pageId].nodes[sectionId].children,[textId],'touch reparent persists through Save');
  assert.equal(draft.pages[pageId].nodes[textId].parentId,sectionId);
  await tab.keyboard.press('Control+z');assert.equal(await nestedText().count(),0,'touch reparent remains undoable after Save');
  assert.deepEqual(await positionalDrop(textId,sectionId,.5),{preview:'inside',remaining:0},'the source is restored as a valid nested layer before checking the ancestor lock');
  assert.equal(await nestedText().count(),1);
  const lockedParent=tab.locator(`.layer-lock-toggle[data-node-id="${sectionId}"]`);
  await lockedParent.click();
  assert.equal(await source.evaluate(row=>row.draggable),false,'a child below a locked parent cannot start a hierarchy drag');
  assert.equal(await rootRow.evaluate(row=>row.draggable),false,'the page root is never a draggable source');
  const beforeRejectedDrop=structuredClone(draft.pages[pageId].nodes[sectionId].children),writesBeforeRejectedDrop=writes.length;
  const rejectedDrop=await source.evaluate((row,{rootId})=>{
    const root=document.querySelector(`.layer-row[data-node-id="${rootId}"]`),dataTransfer=new DataTransfer();
    const start=new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer});row.dispatchEvent(start);
    const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer,clientY:root.getBoundingClientRect().top+root.getBoundingClientRect().height/2});root.dispatchEvent(over);
    root.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
    return {startCancelled:start.defaultPrevented,preview:root.dataset.layerDrop??null,remaining:document.querySelectorAll('.layer-row[data-layer-drop]').length};
  },{rootId});
  assert.deepEqual(rejectedDrop,{startCancelled:true,preview:null,remaining:0},'locked-descendant to root drop is visibly and atomically rejected');
  assert.deepEqual(draft.pages[pageId].nodes[sectionId].children,beforeRejectedDrop,'invalid drops preserve the saved tree');
  assert.equal(writes.length,writesBeforeRejectedDrop,'invalid drops send no Save or Publish request');
  assert.deepEqual(errors,[]);
});

for(const width of [390,1366])test(`new Schedule palette item keeps canonical defaults and separate Save/Publish at ${width}px`,async t=>{
  const document=createDocument(),pageId=document.activePageId,rootId=document.pages[pageId].rootId;
  let draft=structuredClone(document),published=structuredClone(document),revision=1;
  const posts=[],pageErrors=[],publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{
      id:pageId,slug:'schedule-test',title:'Schedule test',content:draft,revision,isPublished:true
    }]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:`revision-${revision}`,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:`revision-${revision}`,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'schedule-test',title:'Schedule test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Schedule test'}});
    const asset=url.pathname==='/p/schedule-test'?'/visual-page.html':url.pathname;
    const file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width<=850,hasTouch:width<=850});
  const editor=await context.newPage(),viewer=await context.newPage();
  for(const page of [editor,viewer]){page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(60_000);page.on('pageerror',error=>pageErrors.push(error.message))}
  await editor.goto(base+'/editor-v2/index.html');
  await editor.locator(`.node[data-node-id="${rootId}"] > .node-head`).waitFor();
  await viewer.goto(base+'/p/schedule-test');
  await viewer.locator('#page-title').waitFor();

  if(await editor.locator('.rail-btn[data-tab="elements"]').isVisible())await editor.locator('.rail-btn[data-tab="elements"]').click();
  else await editor.evaluate(()=>{window.sanciEditor.showLeftTab('elements');window.sanciEditor.openPanel('left')});
  const brandGroup=editor.locator('.element-group-title').filter({hasText:'Közvetítés és közösség'});
  if(await brandGroup.getAttribute('aria-expanded')==='false')await clickWithTargetDiagnostics(editor,brandGroup,{selector:'.element-group-title',text:'Közvetítés és közösség'});
  const palette=editor.locator('#elementList .element');
  const schedulePaletteItem=palette.filter({has:editor.locator('span').getByText('Adásrend',{exact:true})});
  await clickWithTargetDiagnostics(editor,schedulePaletteItem,{selector:'#elementList .element',text:'Adásrend'});
  const scheduleHandle=await editor.waitForFunction(({rootId})=>{
    const root=document.querySelector(`.page-canvas .node[data-node-id="${rootId}"]`);
    return [...(root?.children||[])].find(node=>node.matches('.node')&&node.querySelector(':scope > .node-head small')?.textContent==='schedule')?.dataset.nodeId||false;
  },{rootId});
  const scheduleId=await scheduleHandle.jsonValue();await scheduleHandle.dispose();
  assert.ok(scheduleId,'the palette inserts a Schedule into the Canvas');
  const scheduleNode=editor.locator(`.page-canvas .node[data-node-id="${scheduleId}"]`);
  assert.equal(await scheduleNode.first().locator('.schedule-preview-card').count(),2,'default Schedule configuration renders its preview cards');
  assert.equal(await editor.locator('.schedule-inspector').count(),1,'the inserted Schedule opens its own Inspector');

  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1)?.publish,false,'draft Save does not publish the new Schedule');
  assert.deepEqual(draft.pages[pageId].nodes[scheduleId].props.schedule,DEFAULT_SCHEDULE_CONFIG,'palette insertion persists the full canonical Schedule defaults');
  assert.equal(await viewer.locator(`[data-node-id="${scheduleId}"]`).count(),0,'Save alone leaves the public Schedule unchanged');
  if(!await editor.locator('#inspectorTabContent').isVisible()){if(await editor.locator('#openInspector').isVisible())await editor.locator('#openInspector').click();else await editor.evaluate(()=>window.sanciEditor.openPanel('right'));}
  await editor.locator('#inspectorTabContent').click();
  const scheduleGroup=editor.locator('.schedule-inspector > .inspector-group-title');
  if(await scheduleGroup.getAttribute('aria-expanded')!=='true')await scheduleGroup.click();
  await editor.locator('.schedule-inspector [data-inspector-key=mode] select').selectOption('next');
  await editor.locator('.schedule-inspector [data-inspector-key=nextCardLayout] select').selectOption('horizontal');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[scheduleId].props.schedule.nextCardLayout,'horizontal');
  assert.equal(await viewer.locator(`[data-node-id="${scheduleId}"]`).count(),0);

  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1)?.publish,true,'only explicit Publish updates the public document');
  await viewer.reload({waitUntil:'domcontentloaded'});
  await viewer.locator(`[data-node-id="${scheduleId}"]`).waitFor();
  assert.equal(await viewer.locator(`[data-node-id="${scheduleId}"] .visual-schedule-empty`).textContent(),'Nincs tervezett stream.','published default Schedule reaches the public renderer');
  assert.deepEqual(pageErrors,[],'Editor and public Schedule render without page errors');
  await context.close();
});

for(const width of [390,1366])test(`new YouTube feed palette is configurable and only publishes explicitly at ${width}px`,async t=>{
  const document=createDocument(),pageId=document.activePageId,rootId=document.pages[pageId].rootId;
  let draft=structuredClone(document),published=structuredClone(document),revision=1;
  const posts=[],pageErrors=[],publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{
      id:pageId,slug:'schedule-test',title:'Schedule test',content:draft,revision,isPublished:true
    }]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:`revision-${revision}`,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:`revision-${revision}`,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'schedule-test',title:'Schedule test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/youtube-feed')return json({ok:true,data:{state:'ready',channelId:'UCabcdefghijklmnopqrstuv',observedAt:new Date().toISOString(),items:[{id:'AAAAAAAAAAA',title:'Fresh public Short',kind:'short',publishedAt:'2026-01-01T00:00:00Z'},{id:'BBBBBBBBBBB',title:'Fresh public video',kind:'video',publishedAt:'2026-01-02T00:00:00Z'}]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Schedule test'}});
    const asset=url.pathname==='/p/schedule-test'?'/visual-page.html':url.pathname;
    const file=resolve(publicRoot,'.'+asset);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width<=850,hasTouch:width<=850});
  const editor=await context.newPage(),viewer=await context.newPage();
  for(const page of [editor,viewer]){page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(60_000);page.on('pageerror',error=>pageErrors.push(error.message))}
  await editor.goto(base+'/editor-v2/index.html');
  await editor.locator(`.node[data-node-id="${rootId}"] > .node-head`).waitFor();
  await viewer.goto(base+'/p/schedule-test');
  await viewer.locator('#page-title').waitFor();

  if(await editor.locator('.rail-btn[data-tab="elements"]').isVisible())await editor.locator('.rail-btn[data-tab="elements"]').click();
  else await editor.evaluate(()=>{window.sanciEditor.showLeftTab('elements');window.sanciEditor.openPanel('left')});
  const brandGroup=editor.locator('.element-group-title').filter({hasText:'Közvetítés és közösség'});
  if(await brandGroup.getAttribute('aria-expanded')==='false')await clickWithTargetDiagnostics(editor,brandGroup,{selector:'.element-group-title',text:'Közvetítés és közösség'});
  const palette=editor.locator('#elementList .element');
  const schedulePaletteItem=palette.filter({has:editor.locator('span').getByText('YouTube · automatikus videótár',{exact:true})});
  await clickWithTargetDiagnostics(editor,schedulePaletteItem,{selector:'#elementList .element',text:'YouTube · automatikus videótár'});
  const scheduleHandle=await editor.waitForFunction(({rootId})=>{
    const root=document.querySelector(`.page-canvas .node[data-node-id="${rootId}"]`);
    return [...(root?.children||[])].find(node=>node.matches('.node')&&node.querySelector(':scope > .node-head small')?.textContent==='youtubefeed')?.dataset.nodeId||false;
  },{rootId});
  const scheduleId=await scheduleHandle.jsonValue();await scheduleHandle.dispose();
  assert.ok(scheduleId,'the palette inserts a YouTube feed into the Canvas');
  const scheduleNode=editor.locator(`.page-canvas .node[data-node-id="${scheduleId}"]`);
  assert.equal(await scheduleNode.first().locator('[data-youtube-inert="1"]').count(),1);
  if(!await editor.locator('#inspectorTabContent').isVisible()){if(await editor.locator('#openInspector').isVisible())await editor.locator('#openInspector').click();else await editor.evaluate(()=>window.sanciEditor.openPanel('right'));}
  await editor.locator('#inspectorTabContent').click();
  assert.equal(await editor.getByRole('combobox',{name:'Megjelenítési mód',exact:true}).inputValue(),'videos');
  await editor.getByRole('textbox',{name:'Megjelenített cím',exact:true}).fill('Friss Shorts');
  await editor.getByRole('textbox',{name:'Megjelenített cím',exact:true}).press('Tab');
  await editor.getByRole('combobox',{name:'YouTube tartalom'}).selectOption('shorts');
  await editor.getByRole('combobox',{name:'Megjelenített elemek száma'}).selectOption('3');
  await editor.getByRole('checkbox',{name:'Valódi borítóképek'}).uncheck();

  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1)?.publish,false,'draft Save does not publish the new YouTube feed');
  assert.deepEqual(draft.pages[pageId].nodes[scheduleId].props,{title:'Friss Shorts',displayMode:'videos',feedKind:'shorts',limit:'3',showThumbnail:false,showDate:true,showViews:true,showFilters:true,visitorMode:false,cardStyle:'classic',desktopColumns:'auto',text:'YouTube · automatikus videótár'});
  assert.equal(await viewer.locator(`[data-node-id="${scheduleId}"]`).count(),0,'Save alone leaves the public YouTube feed unchanged');
  await editor.getByRole('combobox',{name:'Videókártya megjelenése',exact:true}).selectOption('compact');
  await editor.getByRole('combobox',{name:'Kompakt videótár – asztali oszlopok',exact:true}).selectOption('6');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[scheduleId].props.desktopColumns,'6');
  assert.equal(await viewer.locator(`[data-node-id="${scheduleId}"]`).count(),0);

  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1)?.publish,true,'only explicit Publish updates the public document');
  await viewer.reload({waitUntil:'domcontentloaded'});
  await viewer.locator(`[data-node-id="${scheduleId}"]`).waitFor();
  await viewer.locator(`[data-node-id="${scheduleId}"] [data-youtube-state=ready]`).waitFor();
  assert.equal(await viewer.locator('.creator-youtube-feed-name').textContent(),'Fresh public Short');
  assert.equal(await viewer.locator('[data-youtube-card-style=compact]').getAttribute('data-youtube-desktop-columns'),'6');
  assert.deepEqual(pageErrors,[],'Editor and public YouTube feed render without page errors');
  await context.close();
});

 test('layout primitives, Flex, Grid and blank Table palette items expose controls and survive draft save/reload',async t=>{
  const initial=createDocument(),pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
  let draft=structuredClone(initial),published=structuredClone(initial),revision=1;
  const posts=[],errors=[],publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.has('archived')?[]:[{id:pageId,slug:'layout-qa',title:'Layout QA',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,isPublished:true,parentPageId:null},revisions:[{id:'revision-'+revision,version:revision}]}});
      let raw='';for await(const chunk of req)raw+=chunk;const request=JSON.parse(raw);posts.push(request);draft=structuredClone(request.document);if(request.publish)published=structuredClone(draft);revision++;
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'layout-qa',title:'Layout QA',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Layout QA'}});
    const asset=url.pathname==='/p/layout-qa'?'/visual-page.html':url.pathname,file=resolve(publicRoot,'.'+asset);if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:1366,height:850}}),viewer=await browser.newPage({viewport:{width:1366,height:850}});editor.setDefaultTimeout(10000);viewer.setDefaultTimeout(10000);editor.on('pageerror',error=>errors.push(error.message));viewer.on('pageerror',error=>errors.push(error.message));
  await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
  await editor.locator('.node[data-node-id="'+rootId+'"] > .node-head').waitFor();
  const ids={};
  for(const [type,label,property] of [
    ['section','Section',null],['container','Container',null],['stack','Stack',null],
    ['row','Row',null],['columns','Columns',null],['flex','Flex','flex.direction'],['grid','Grid','grid.columns']
  ]){
    await editor.locator('.rail-btn[data-tab="elements"]').click();
    const group=editor.locator('.element-group-title').filter({hasText:'Layout'}).first();
    if(await group.getAttribute('aria-expanded')==='false')await clickWithTargetDiagnostics(editor,group,{selector:'.element-group-title',text:'Layout'});
    const palette=editor.locator('#elementList .element').filter({has:editor.locator('span').getByText(label,{exact:true})});
    await clickWithTargetDiagnostics(editor,palette,{selector:'#elementList .element',text:label});
    const handle=await editor.waitForFunction(type=>[...document.querySelectorAll('.page-canvas .node')].find(n=>n.querySelector(':scope > .node-head small')?.textContent===type)?.dataset.nodeId||false,type);
    ids[type]=await handle.jsonValue();await handle.dispose();
    if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
    if(property){
      await editor.locator('.inspector-tabs button').first().click();
      await editor.locator('#inspectorBody [data-property-id="'+property+'"]').first().waitFor({state:'attached'});
      assert.equal(await editor.locator('#inspectorBody [data-property-id="layout.display"] select').first().inputValue(),type);
    }
  }
  await editor.locator('.rail-btn[data-tab="elements"]').click();
  const tableButton=editor.locator('.element').filter({has:editor.getByText('Táblázat',{exact:true})});
  const tableGroup=editor.locator('#elementList .element-group').filter({has:tableButton});
  const search=tableGroup.locator(tableButton);
  const title=tableGroup.locator('.element-group-title').first();
  if(await title.getAttribute('aria-expanded')==='false')await title.click();
  await clickWithTargetDiagnostics(editor,search,{selector:'#elementList .element',text:'Táblázat'});
  const tableHandle=await editor.waitForFunction(()=>[...document.querySelectorAll('.page-canvas .node')].find(n=>n.querySelector(':scope > .node-head small')?.textContent==='table')?.dataset.nodeId||false);
  ids.table=await tableHandle.jsonValue();await tableHandle.dispose();
  if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').nth(1).click();
  const tableTools=editor.locator('.content-table-tools');
  const cell=tableTools.getByLabel('Kiválasztott cella',{exact:true});
  await cell.waitFor();assert.equal(await cell.isEnabled(),true);assert.equal(await cell.inputValue(),'');
  assert.match(await tableTools.getByRole('status').textContent(),/1 \/ 100 sor/);
  await cell.fill('Első cella');await tableTools.getByRole('button',{name:'Oszlop beszúrása utána'}).click();
  assert.equal(await tableTools.getByLabel('Táblázat oszlopa').locator('option').count(),2);
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false);
  for(const type of ['section','container','stack','row','columns','flex','grid']){
    assert.ok(draft.pages[pageId].nodes[ids[type]],type+' palette insertion is included in the saved Page Model');
    if(type==='flex'||type==='grid')assert.equal(draft.pages[pageId].nodes[ids[type]].style.display,type);
  }
  await viewer.goto('http://127.0.0.1:'+server.address().port+'/p/layout-qa');
  for(const type of ['section','container','stack','row','columns','flex','grid'])assert.equal(await viewer.locator(`[data-node-id="${ids[type]}"]`).count(),0,type+' remains private draft data after Save');
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false,'the first write is Save only');
  assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.rows,[['Első cella','']]);
  await editor.reload();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  for(const type of ['section','container','stack','row','columns','flex','grid']){
    const row=editor.locator(`.layer-row[data-node-id="${ids[type]}"]`);
    if(!await row.isVisible())await editor.locator('.rail-btn[data-tab="layers"]').click();
    await row.click();
    await editor.locator(`.page-canvas .node.selected[data-node-id="${ids[type]}"]`).waitFor();
    if(type==='flex'||type==='grid'){
      if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
      await editor.locator('.inspector-tabs button').first().click();
      const property=type==='flex'?'flex.direction':'grid.columns';
      await editor.locator('#inspectorBody [data-property-id="'+property+'"]').first().waitFor({state:'attached'});
      assert.equal(await editor.locator('#inspectorBody [data-property-id="layout.display"] select').first().inputValue(),type);
    }
  }
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true,'explicit Publish is the only public write');
  await viewer.reload();
  for(const type of ['section','container','stack','row','columns','flex','grid'])await viewer.locator(`[data-node-id="${ids[type]}"]`).waitFor();
  assert.equal(posts.length,2);assert.deepEqual(errors,[]);
 });
