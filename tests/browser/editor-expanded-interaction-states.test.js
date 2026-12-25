import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261203-editor-pro-authoring-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

test('native pressed and expanded styles persist, preview independently and follow real browser state',async t=>{
  const model=createEditorState(createDocument(createPage(),{modern:true})),page=activePage(model),pageId=page.id,rootId=page.rootId;
  const add=(type,props,style,authored=true)=>{execute(model,{type:'element.add',payload:{type,parentId:rootId,authored,props,style}});return model.selection.primaryId};
  const background={backgroundColor:'#eef2ff',color:'#112233'};
  const button=add('button',{text:'Press action'},{...background,width:'220px',height:'70px'});
  const sections=[{title:'First disclosure',text:'First panel'},{title:'Second disclosure',text:'Second panel'}];
  const accordion=add('accordion',{openFirst:false,singleOpen:false,items:sections},{...background,width:'300px'});
  const dropdown=add('dropdown',{openFirst:false,items:sections},{...background,width:'300px'});
  const legacy=add('accordion',{openFirst:false},{...background,width:'300px'},false);
  const modal=add('modal',{triggerText:'Open modal',title:'Modal',description:'Modal content',closeText:'Close'}, {...background,width:'280px'});
  const text=add('text',{text:'Non-interactive text'},background);
  const tabs=add('tabs',{items:[{title:'One',text:'First panel'},{title:'Two',text:'Second panel'}]},background);
  const siblingTabs=add('tabs',{items:[{title:'Other one',text:'First panel'},{title:'Other two',text:'Second panel'}]},background);
  // The actual native button has a valid idempotent Page Action. Closing an
  // already-closed second detail leaves the measured first detail untouched.
  execute(model,{type:'element.update',payload:{nodeId:button,patch:{interactions:[{schemaVersion:1,event:'click',action:'close-disclosure',targetId:dropdown,itemIndex:1}]}}});
  const set=(nodeId,state,patch)=>execute(model,{type:'states.set',payload:{nodeId,state,device:'desktop',patch}});
  set(button,'active',{backgroundColor:'#123456',scale:'0.95'});set(button,'hover',{backgroundColor:'#336699'});set(button,'focus-visible',{backgroundColor:'#abcdef'});
  set(accordion,'expanded',{backgroundColor:'#345678',translate:'0px 8px'});
  for(const id of [dropdown,legacy,modal])set(id,'expanded',{backgroundColor:'#654321'});
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'state-user',role:'editor'}}});
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'State effects',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:'state-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{ownerUserId:'state-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'State effects',description:'',content:published.pages[pageId]}});
    if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'State fixture'}});
    const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:768,height:900}});
  for(const window of [editor,viewer]){window.setDefaultTimeout(15000);window.on('pageerror',error=>errors.push(error.message));}
  const base='http://127.0.0.1:'+server.address().port;
  await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');
  const target=id=>editor.locator(`.node[data-node-id="${id}"]`),live=id=>viewer.locator(`.visual-editor-node[data-node-id="${id}"]`);
  const bg=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
  const waitBg=async(locator,color)=>{await locator.evaluate(async(el,color)=>{const end=performance.now()+2000;while(getComputedStyle(el).backgroundColor!==color&&performance.now()<end)await new Promise(requestAnimationFrame)},color);assert.equal(await bg(locator),color)};
  const scale=locator=>locator.evaluate(el=>getComputedStyle(el).scale);
  const group=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),picker=group.getByLabel('Állapot előnézete',{exact:true});
  const select=async(id,mode)=>{
    await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await target(id).evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').nth(2).click();const title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    if(mode)await picker.selectOption(mode);
  };
  const choices=()=>picker.locator('option').evaluateAll(options=>options.map(option=>option.value));
  const editColor=async(value)=>{
    const field=group.locator('[data-state-property="backgroundColor"]');assert.equal(await field.getAttribute('data-property-command'),'states.set');
    const input=field.locator('input[type="text"]');await input.fill(value);await input.press('Tab');
  };
  await select(button,'active');assert.deepEqual(await choices(),['none','hover','focus-visible','active','disabled']);
  assert.equal(await target(button).getAttribute('data-editor-state'),'active');assert.equal(await bg(target(button)),'rgb(18, 52, 86)');
  assert.equal(await target(button).evaluate(el=>el.matches(':active')),false,'forced preview does not press native UI');
  await editColor('#884422');assert.equal(await bg(target(button)),'rgb(136, 68, 34)');assert.equal(await scale(target(button)),'0.95');
  await editor.emulateMedia({reducedMotion:'reduce'});assert.equal(await scale(target(button)),'none');assert.equal(await bg(target(button)),'rgb(136, 68, 34)');
  await editor.emulateMedia({reducedMotion:'no-preference'});
  await select(text);assert.deepEqual(await choices(),['none','hover','focus-visible']);assert.equal(await picker.inputValue(),'none');assert.equal(await target(text).getAttribute('data-editor-state'),null);
  await select(accordion,'expanded');assert.deepEqual(await choices(),['none','hover','focus-visible','expanded','collapsed']);
  const detail=target(accordion).locator('details').first();assert.equal(await detail.evaluate(el=>el.open),false,'preview does not mutate authored disclosure state');
  assert.equal(await bg(target(accordion)),'rgb(52, 86, 120)');await editColor('#447799');assert.equal(await bg(target(accordion)),'rgb(68, 119, 153)');
  assert.equal(await detail.evaluate(el=>el.open),false);
  const reset=group.locator('.property-reset[data-property-key="backgroundColor"][data-property-command="states.set"]');await reset.click();assert.equal(await bg(target(accordion)),'rgb(52, 86, 120)');
  await editor.locator('#undo').click();assert.equal(await bg(target(accordion)),'rgb(68, 119, 153)');await editor.locator('#redo').click();assert.equal(await bg(target(accordion)),'rgb(52, 86, 120)');await editor.locator('#undo').click();
  const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(publish=>document.querySelector('#saveStatus').textContent.startsWith(publish?'Publikálva':'Mentve'),publish);assert.equal(posts.at(-1).publish,publish)};
  await save(false);assert.equal(draft.pages[pageId].nodes[button].states.active.tablet.backgroundColor,'#884422');assert.equal(draft.pages[pageId].nodes[accordion].states.expanded.tablet.backgroundColor,'#447799');
  assert.equal(draft.pages[pageId].nodes[accordion].props.openFirst,false);assert.equal(JSON.stringify(draft).includes('data-editor-state'),false);
  // Use native pointer down/up, not synthetic DOM events, to verify :active.
  const press=async(color,releaseColor='rgb(51, 102, 153)')=>{
    await live(button).hover();await viewer.mouse.down();assert.equal(await live(button).evaluate(el=>el.matches(':active')),true);assert.equal(await bg(live(button)),color);
    await viewer.mouse.up();assert.equal(await live(button).evaluate(el=>el.matches(':active')),false);assert.equal(await bg(live(button)),releaseColor);
  };
  await press('rgb(18, 52, 86)');const toggle=async(id,color)=>{
    const node=live(id),item=node.locator('details').first();assert.equal(await bg(node),'rgb(238, 242, 255)');
    await item.locator('summary').click();assert.equal(await item.evaluate(el=>el.open),true);assert.equal(await bg(node),color);
    await item.locator('summary').focus();await viewer.keyboard.press('Space');assert.equal(await item.evaluate(el=>el.open),false);assert.equal(await bg(node),'rgb(238, 242, 255)');
  };
  await toggle(accordion,'rgb(52, 86, 120)');
  await editor.reload({waitUntil:'domcontentloaded'});await select(button,'active');assert.equal(await bg(target(button)),'rgb(136, 68, 34)');await select(accordion,'expanded');assert.equal(await bg(target(accordion)),'rgb(68, 119, 153)');
  await save(true);await viewer.reload();await press('rgb(136, 68, 34)');await toggle(accordion,'rgb(68, 119, 153)');
  await toggle(dropdown,'rgb(101, 67, 33)');await toggle(legacy,'rgb(101, 67, 33)');
  const modalNode=live(modal),trigger=modalNode.locator('[data-creator-modal-open]'),dialog=modalNode.locator('dialog');await trigger.click();assert.equal(await dialog.evaluate(el=>el.open),true);assert.equal(await trigger.getAttribute('aria-expanded'),'true');assert.equal(await bg(modalNode),'rgb(101, 67, 33)');
  await viewer.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [data-creator-modal-open]`)?.getAttribute('aria-expanded')==='false',modal);assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.equal(await bg(modalNode),'rgb(238, 242, 255)');
  // Own direct group only: a nested unrelated detail cannot activate this node.
  await live(accordion).evaluate(el=>{const wrapper=document.createElement('div');wrapper.innerHTML='<details open><summary>Nested unrelated</summary></details>';el.append(wrapper)});assert.equal(await bg(live(accordion)),'rgb(238, 242, 255)');
  // Keep the focus-visible cue above simultaneous real press state.
  await viewer.keyboard.press('Tab');await live(button).focus();assert.equal(await live(button).evaluate(el=>el.matches(':focus-visible')),true);await viewer.keyboard.down('Space');assert.equal(await live(button).evaluate(el=>el.matches(':active')),true);assert.equal(await bg(live(button)),'rgb(171, 205, 239)');await viewer.keyboard.up('Space');
  await viewer.emulateMedia({reducedMotion:'reduce'});await live(accordion).locator('summary').first().click();assert.equal(await bg(live(accordion)),'rgb(68, 119, 153)');assert.equal(await live(accordion).evaluate(el=>getComputedStyle(el).translate),'none');
  await viewer.emulateMedia({reducedMotion:'no-preference'});await viewer.setViewportSize({width:390,height:900});await viewer.reload();await press('rgb(136, 68, 34)');await toggle(accordion,'rgb(68, 119, 153)');
  const touch=await browser.newPage({viewport:{width:390,height:900},hasTouch:true});touch.setDefaultTimeout(15000);touch.on('pageerror',error=>errors.push(error.message));await touch.goto(base+'/p/test');const touchBtn=touch.locator(`.visual-editor-node[data-node-id="${button}"]`);await touchBtn.tap();assert.equal(await bg(touchBtn),'rgb(238, 242, 255)');
  // Actual selected-tab design, not an outer widget or merely a preview flag.
  await select(tabs,'selected');assert.deepEqual(await choices(),['none','hover','focus-visible','selected']);
  const editorTab=target(tabs).getByRole('tab',{name:'One'}),editorTab2=target(tabs).getByRole('tab',{name:'Two'});
  await editColor('#225588');assert.equal(await bg(editorTab),'rgb(34, 85, 136)');assert.notEqual(await bg(editorTab2),'rgb(34, 85, 136)');
  await editorTab2.click();assert.equal(await editorTab2.getAttribute('aria-selected'),'true');await waitBg(editorTab2,'rgb(34, 85, 136)');assert.equal(await bg(editorTab2),'rgb(34, 85, 136)');assert.notEqual(await bg(editorTab),'rgb(34, 85, 136)');
  assert.notEqual(await bg(target(siblingTabs).getByRole('tab').first()),'rgb(34, 85, 136)');
  await select(button,'disabled');await editColor('#775533');assert.equal(await bg(target(button)),'rgb(119, 85, 51)');
  assert.equal(await target(button).getAttribute('data-preview-native-disabled'),null,'preview does not actually disable the model');
  await editor.locator('#inspectorTabContent').click();await editor.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).check();
  assert.equal(await target(button).getAttribute('data-preview-native-disabled'),'1');
  await save(false);assert.equal(draft.pages[pageId].nodes[button].props.disabled,true);assert.equal(draft.pages[pageId].nodes[button].interactions.length,1);
  assert.equal(await live(button).evaluate(el=>el.disabled),false,'Save does not change public button');
  assert.notEqual(await bg(live(tabs).getByRole('tab',{selected:true})),'rgb(34, 85, 136)');
  await editor.reload({waitUntil:'domcontentloaded'});await select(button,'disabled');assert.equal(await bg(target(button)),'rgb(119, 85, 51)');
  await editor.locator('#inspectorTabContent').click();assert.equal(await editor.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).isChecked(),true);
  await save(true);await viewer.reload();
  assert.equal(await live(button).evaluate(el=>el.tagName),'BUTTON');assert.equal(await live(button).isDisabled(),true);assert.equal(await live(button).getAttribute('data-page-action'),null);assert.equal(await bg(live(button)),'rgb(119, 85, 51)');
  await live(button).hover();await waitBg(live(button),'rgb(119, 85, 51)');assert.equal(await bg(live(button)),'rgb(119, 85, 51)','disabled state beats hover');
  const panel=live(dropdown).locator('details').nth(1);await panel.locator('summary').click();assert.equal(await panel.evaluate(el=>el.open),true);
  await live(button).evaluate(el=>el.click());assert.equal(await panel.evaluate(el=>el.open),true,'disabled native control cannot run the retained action');
  await live(button).evaluate(el=>el.focus());assert.equal(await live(button).evaluate(el=>document.activeElement===el),false,'disabled control cannot take focus');
  const publicTabs=live(tabs),first=publicTabs.getByRole('tab',{name:'One'}),second=publicTabs.getByRole('tab',{name:'Two'});
  assert.equal(await bg(first),'rgb(34, 85, 136)');assert.notEqual(await bg(second),'rgb(34, 85, 136)');
  await first.focus();await viewer.keyboard.press('ArrowRight');assert.equal(await second.getAttribute('aria-selected'),'true');await waitBg(second,'rgb(34, 85, 136)');assert.notEqual(await bg(first),'rgb(34, 85, 136)');
  assert.notEqual(await bg(live(siblingTabs).getByRole('tab').first()),'rgb(34, 85, 136)');
  await viewer.setViewportSize({width:1366,height:900});await viewer.reload();assert.notEqual(await bg(live(tabs).getByRole('tab',{selected:true})),'rgb(34, 85, 136)','tablet override does not leak to desktop');
  await viewer.setViewportSize({width:390,height:900});await viewer.reload();assert.equal(await bg(live(tabs).getByRole('tab',{selected:true})),'rgb(34, 85, 136)');
  await editor.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).uncheck();await save(false);assert.equal(await live(button).isDisabled(),true);
  await save(true);await viewer.reload();assert.equal(await live(button).isDisabled(),false);assert.equal(await live(button).getAttribute('data-page-action'),'close-disclosure');
  await live(dropdown).locator('details').nth(1).locator('summary').click();await live(button).click();assert.equal(await live(dropdown).locator('details').nth(1).evaluate(el=>el.open),false,'reenabled action works');
  // Independent collapsed appearance: model Save stays private, explicit
  // preview leaves native open flags unchanged. Actual all-closed semantics.
  for(const [id,color] of [[accordion,'#225588'],[dropdown,'#335577'],[legacy,'#445566'],[modal,'#556677']]){
    await select(id,'collapsed');await editColor(color);
    assert.equal(await target(id).getAttribute('data-editor-state'),'collapsed');
    assert.equal(await bg(target(id)),`rgb(${parseInt(color.slice(1,3),16)}, ${parseInt(color.slice(3,5),16)}, ${parseInt(color.slice(5,7),16)})`);
    assert.equal(await target(id).locator('details[open],dialog[open]').count(),0);
    if(id===modal){
      const mirror=target(modal).locator('[data-creator-modal-preview="1"]');assert.equal(await target(modal).locator('dialog').count(),0,'editor modal remains an inert mirror');
      await mirror.evaluate(el=>{const issue=document.createElement('small');issue.className='creator-modal-preview-issue';el.append(issue)});assert.equal(await bg(target(modal)),'rgb(238, 242, 255)','invalid inert mirror cannot show a valid collapsed appearance');await mirror.locator('.creator-modal-preview-issue').evaluate(el=>el.remove());
      assert.equal(await bg(target(modal)),'rgb(85, 102, 119)');
    }
  }
  await save(false);assert.equal(draft.pages[pageId].nodes[accordion].states.collapsed.tablet.backgroundColor,'#225588');
  await viewer.reload();assert.equal(await bg(live(accordion)),'rgb(238, 242, 255)');
  await editor.reload({waitUntil:'domcontentloaded'});await select(accordion,'collapsed');assert.equal(await bg(target(accordion)),'rgb(34, 85, 136)');
  await save(true);await viewer.reload();
  for(const [id,color] of [[accordion,'rgb(34, 85, 136)'],[dropdown,'rgb(51, 85, 119)'],[legacy,'rgb(68, 85, 102)']]){
    const node=live(id);assert.equal(await bg(node),color);const first=node.locator('details').first();await first.locator('summary').click();assert.notEqual(await bg(node),color);
    await first.locator('summary').focus();await viewer.keyboard.press('Space');assert.equal(await bg(node),color);
  }
  const closedModal=live(modal);assert.equal(await bg(closedModal),'rgb(85, 102, 119)');await closedModal.locator('[data-creator-modal-open]').click();assert.equal(await bg(closedModal),'rgb(101, 67, 33)');await viewer.keyboard.press('Escape');await closedModal.locator('dialog').waitFor({state:'hidden'});assert.equal(await bg(closedModal),'rgb(85, 102, 119)');
  const closed=live(accordion),items=closed.locator('details');
  await items.nth(0).locator('summary').click();await items.nth(1).locator('summary').click();assert.equal(await closed.locator('details[open]').count(),2);await items.nth(0).locator('summary').click();assert.equal(await closed.locator('details[open]').count(),1);assert.equal(await bg(closed),'rgb(68, 119, 153)','one direct open item prevents collapsed appearance');await items.nth(1).locator('summary').click();assert.equal(await bg(closed),'rgb(34, 85, 136)');
  await closed.evaluate(el=>{const wrapper=document.createElement('div');wrapper.innerHTML='<details open><summary>Nested unrelated</summary></details>';el.append(wrapper)});assert.equal(await bg(closed),'rgb(34, 85, 136)','unrelated open detail cannot suppress valid closed group');
  await closed.evaluate(el=>el.querySelector(':scope > .creator-accordion').remove());assert.equal(await bg(closed),'rgb(238, 242, 255)','missing direct native group cannot look collapsed');
  await viewer.setViewportSize({width:1366,height:900});await viewer.reload();assert.equal(await bg(live(accordion)),'rgb(238, 242, 255)','tablet override does not leak to desktop');
  await viewer.setViewportSize({width:390,height:900});await viewer.reload();assert.equal(await bg(live(accordion)),'rgb(34, 85, 136)');
  assert.deepEqual(errors,[]);
});

test('native media-error styles follow actual load failures, scoped recovery and Save/Publish independently',async t=>{
 const model=createEditorState(createDocument(createPage(),{modern:true})),page=activePage(model),pageId=page.id,rootId=page.rootId;
 const add=(type,props,authored=true)=>{execute(model,{type:'element.add',payload:{type,parentId:rootId,authored,props,style:{backgroundColor:'#eef2ff',width:'300px',height:'120px'}}});return model.selection.primaryId};
 const bad=add('image',{src:'/assets/qa-missing.png',alt:'Broken picture',loading:'eager'}),good=add('image',{src:'/assets/qa-good.png',alt:'Working picture',loading:'eager'}),video=add('video',{src:'/assets/qa-missing.mp4',controls:true}),audio=add('audio',{src:'/assets/qa-missing.mp3',controls:true}),legacy=add('image',{src:'/assets/qa-missing.png',alt:'Legacy broken',caption:'Legacy caption',loading:'eager'},false);
 for(const id of [bad,good,video,audio,legacy])execute(model,{type:'states.set',payload:{nodeId:id,state:'media-error',device:'desktop',patch:{backgroundColor:'#123456',scale:'0.95'}}});
 let draft=structuredClone(model.document),published=structuredClone(draft),version=1;const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=','base64');
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(u.pathname==='/assets/qa-good.png')return res.writeHead(200,{'content-type':'image/png'}).end(png);
  if(u.pathname.startsWith('/assets/qa-missing.'))return res.writeHead(404).end();
  if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'state-user',role:'editor'}}});
  if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Media states',content:draft,revision:version,isPublished:true}]});
  if(u.pathname==='/api/admin/editor'){if(req.method==='GET')return json({ok:true,data:{ownerUserId:'state-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);return json({ok:true,data:{ownerUserId:'state-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}})}
  if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Media states',description:'',content:published.pages[pageId]}});
  if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Media fixture'}});
  const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:768,height:900}});for(const p of [editor,viewer]){p.setDefaultTimeout(15000);p.on('pageerror',error=>errors.push(error.message));}
 const base='http://127.0.0.1:'+server.address().port;await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');
 const target=id=>editor.locator(`.node[data-node-id="${id}"]`),live=id=>viewer.locator(`.visual-editor-node[data-node-id="${id}"]`),bg=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
 const waitState=async(locator,state)=>{await locator.evaluate(async(el,state)=>{const end=performance.now()+8000;while((el.dataset.creatorMediaState||null)!==state&&performance.now()<end)await new Promise(requestAnimationFrame)},state);assert.equal(await locator.getAttribute('data-creator-media-state'),state)};
 for(const id of [bad,video,audio,legacy]){await waitState(live(id),'error');assert.equal(await bg(live(id)),'rgb(18, 52, 86)')}
 await live(good).locator('img').evaluate(img=>img.decode());await waitState(live(good),null);assert.equal(await bg(live(good)),'rgb(238, 242, 255)');
 // A real successful resource and an unrelated nested element cannot claim failure.
 await live(good).evaluate(el=>{el.querySelector('img').dispatchEvent(new Event('error'));const other=document.createElement('img');other.src='/assets/qa-missing.png';el.append(other)});
 await waitState(live(good),null);assert.equal(await bg(live(good)),'rgb(238, 242, 255)');
 // Real failure recovery on the same native element; no observer-driven reload.
 await live(bad).locator('img').evaluate(async img=>{img.src='/assets/qa-good.png';await img.decode()});await waitState(live(bad),null);assert.equal(await bg(live(bad)),'rgb(238, 242, 255)');
 await live(bad).locator('img').evaluate(img=>img.src='/assets/qa-missing.png');await waitState(live(bad),'error');
 await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await target(good).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabAdvanced').click();
 const group=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();const picker=group.getByLabel('Állapot előnézete',{exact:true});assert.deepEqual(await picker.locator('option').evaluateAll(options=>options.map(o=>o.value)),['none','hover','focus-visible','media-error']);await picker.selectOption('media-error');await target(good).locator('img').evaluate(img=>img.decode());assert.equal(await bg(target(good)),'rgb(18, 52, 86)');assert.equal(await target(good).getAttribute('data-creator-media-state'),null,'visual preview cannot manufacture a media failure');assert.ok((await target(good).locator('img').getAttribute('src')).endsWith('/assets/qa-good.png'));await picker.selectOption('none');assert.equal(await bg(target(good)),'rgb(238, 242, 255)');await target(bad).evaluate(el=>el.click());await picker.selectOption('media-error');
 const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill('#775533');await input.press('Tab');assert.equal(await bg(target(bad)),'rgb(119, 85, 51)');
 await editor.emulateMedia({reducedMotion:'reduce'});assert.equal(await target(bad).evaluate(el=>getComputedStyle(el).scale),'none');assert.equal(await bg(target(bad)),'rgb(119, 85, 51)');
 const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(p=>document.querySelector('#saveStatus').textContent.startsWith(p?'Publikálva':'Mentve'),publish);assert.equal(posts.at(-1).publish,publish)};
 await save(false);assert.equal(draft.pages[pageId].nodes[bad].states['media-error'].tablet.backgroundColor,'#775533');assert.equal(JSON.stringify(draft).includes('data-creator-media-state'),false);assert.equal(JSON.stringify(draft).includes('data-editor-state'),false);
 await viewer.reload();await waitState(live(bad),'error');assert.equal(await bg(live(bad)),'rgb(18, 52, 86)');
 await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await target(bad).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabAdvanced').click();if(await title.getAttribute('aria-expanded')==='false')await title.click();await picker.selectOption('media-error');assert.equal(await bg(target(bad)),'rgb(119, 85, 51)');
 await save(true);await viewer.reload();await waitState(live(bad),'error');assert.equal(await bg(live(bad)),'rgb(119, 85, 51)');
 await viewer.setViewportSize({width:1366,height:900});await viewer.reload();await waitState(live(bad),'error');assert.equal(await bg(live(bad)),'rgb(18, 52, 86)');
 await viewer.setViewportSize({width:390,height:900});await viewer.reload();await waitState(live(bad),'error');assert.equal(await bg(live(bad)),'rgb(119, 85, 51)');assert.deepEqual(errors,[]);
});

test('collection media-error follows each native figure independently with no thumbnail or lightbox false positives',async t=>{
 const model=createEditorState(createDocument(createPage(),{modern:true})),page=activePage(model),pageId=page.id,rootId=page.rootId;
 const add=(type,props,authored=true)=>{execute(model,{type:'element.add',payload:{type,parentId:rootId,authored,props,style:{backgroundColor:'#eef2ff',width:'300px',height:'120px'}}});return model.selection.primaryId};
 const img=(src,alt,extra={})=>({src,alt,loading:'eager',...extra});
 const items=[img('/assets/qa-missing.png','Broken'),img('/assets/qa-good.png','Working'),img('/assets/qa-missing.png','',{decorative:true})];
 const gallery=add('gallery',{ariaLabel:'Pictures',items}),carousel=add('carousel',{ariaLabel:'Slides',items,slidePicker:true,pickerStyle:'thumbnails'});
 const legacyGallery=add('gallery',{contentModel:{version:1,items:[{src:'/assets/qa-missing.png',alt:'Broken',caption:'First'},{src:'/assets/qa-good.png',alt:'Working',caption:'Second'}]}},false);
 const legacyCarousel=add('carousel',{contentModel:{version:1,items:[{src:'/assets/qa-missing.png',alt:'Broken',label:'First',content:'First'},{src:'/assets/qa-good.png',alt:'Working',label:'Second',content:'Second'},{src:'',alt:'',label:'Text only',content:'Third'}]}},false);
 for(const id of [gallery,carousel,legacyGallery,legacyCarousel])execute(model,{type:'states.set',payload:{nodeId:id,state:'media-error',device:'desktop',patch:{backgroundColor:'#123456',scale:'0.95'}}});
 let draft=structuredClone(model.document),published=structuredClone(draft),version=1;const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=','base64');
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(u.pathname==='/assets/qa-good.png')return res.writeHead(200,{'content-type':'image/png'}).end(png);
  if(u.pathname.startsWith('/assets/qa-missing.'))return res.writeHead(404).end();
  if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'state-user',role:'editor'}}});
  if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Media states',content:draft,revision:version,isPublished:true}]});
  if(u.pathname==='/api/admin/editor'){if(req.method==='GET')return json({ok:true,data:{ownerUserId:'state-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);return json({ok:true,data:{ownerUserId:'state-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}})}
  if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Media states',description:'',content:published.pages[pageId]}});
  if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Media fixture'}});
  const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:768,height:900}});for(const p of [editor,viewer]){p.setDefaultTimeout(15000);p.on('pageerror',error=>errors.push(error.message));}
 const base='http://127.0.0.1:'+server.address().port;await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');
 const target=id=>editor.locator(`.node[data-node-id="${id}"]`),live=id=>viewer.locator(`.visual-editor-node[data-node-id="${id}"]`),bg=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
 const waitState=async(locator,state)=>{await locator.evaluate(async(el,state)=>{const end=performance.now()+8000;while((el.dataset.creatorMediaState||null)!==state&&performance.now()<end)await new Promise(requestAnimationFrame)},state);assert.equal(await locator.getAttribute('data-creator-media-state'),state)};
 for(const [id,selector] of [[gallery,'.creator-gallery > figure'],[carousel,'.creator-carousel > figure'],[legacyGallery,'.visual-gallery-thumb'],[legacyCarousel,'.visual-carousel-slide']]){
  const item=live(id).locator(selector),bad=item.nth(0),good=item.nth(1);
  // Hidden slides may be lazy loaded; explicitly let the normal browser load them.
  await bad.locator('img').evaluate(img=>img.loading='eager');await good.locator('img').evaluate(img=>img.loading='eager');
  await waitState(bad,'error');assert.equal(await bg(bad),'rgb(18, 52, 86)');
  await good.locator('img').evaluate(img=>img.decode());await waitState(good,null);assert.notEqual(await bg(good),'rgb(18, 52, 86)');
  assert.equal(await live(id).getAttribute('data-creator-media-state'),null);
  if(await item.count()>2)assert.equal(await item.nth(2).getAttribute('data-creator-media-state'),null);
  await good.evaluate(el=>{el.querySelector('img').dispatchEvent(new Event('error'));const other=document.createElement('img');other.src='/assets/qa-missing.png';el.append(other)});
  await waitState(good,null);
  await bad.locator('img').first().evaluate(async img=>{img.src='/assets/qa-good.png';await img.decode()});await waitState(bad,null);assert.notEqual(await bg(bad),'rgb(18, 52, 86)');
  await bad.locator('img').first().evaluate(img=>img.src='/assets/qa-missing.png');await waitState(bad,'error');
 }
 const thumb=live(carousel).locator('.creator-carousel-thumbnail-media img').nth(1);
 await thumb.evaluate(img=>{img.loading='eager';img.src='/assets/qa-missing.png'});
 await thumb.evaluate(async img=>{try{await img.decode()}catch{}});
 await waitState(live(carousel).locator('.creator-carousel > figure').nth(1),null);
 assert.equal(await live(carousel).locator('.creator-carousel-thumbnail-media img[data-creator-media-state]').count(),0);

 const lightboxImage=live(legacyGallery).locator('.visual-gallery-dialog img');
 await lightboxImage.evaluate(img=>img.src='/assets/qa-missing.png');await lightboxImage.evaluate(async img=>{try{await img.decode()}catch{}});
 await waitState(live(legacyGallery).locator('.visual-gallery-thumb').nth(1),null);
 assert.equal(await live(legacyGallery).locator('.visual-gallery-dialog [data-creator-media-state]').count(),0);

 await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await target(gallery).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabAdvanced').click();
 const group=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();
 const picker=group.getByLabel('Állapot előnézete',{exact:true});await picker.selectOption('media-error');
 const figures=target(gallery).locator('.creator-gallery > figure');await figures.nth(1).locator('img').evaluate(img=>img.decode());
 assert.equal(await bg(figures.nth(1)),'rgb(18, 52, 86)');assert.equal(await figures.nth(1).getAttribute('data-creator-media-state'),null);assert.notEqual(await bg(figures.nth(2)),'rgb(18, 52, 86)');
 const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill('#775533');await input.press('Tab');assert.equal(await bg(figures.nth(1)),'rgb(119, 85, 51)');
 await editor.emulateMedia({reducedMotion:'reduce'});assert.equal(await figures.nth(1).evaluate(el=>getComputedStyle(el).scale),'none');assert.equal(await bg(figures.nth(1)),'rgb(119, 85, 51)');
 const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(p=>document.querySelector('#saveStatus').textContent.startsWith(p?'Publikálva':'Mentve'),publish);assert.equal(posts.at(-1).publish,publish)};
 await save(false);assert.equal(draft.pages[pageId].nodes[gallery].states['media-error'].tablet.backgroundColor,'#775533');assert.equal(JSON.stringify(draft).includes('data-creator-media-state'),false);
 await viewer.reload();const bad=live(gallery).locator('.creator-gallery > figure').first();await waitState(bad,'error');assert.equal(await bg(bad),'rgb(18, 52, 86)');
 await save(true);await viewer.reload();await waitState(bad,'error');assert.equal(await bg(bad),'rgb(119, 85, 51)');
 await viewer.setViewportSize({width:1366,height:900});await viewer.reload();await waitState(bad,'error');assert.equal(await bg(bad),'rgb(18, 52, 86)');
 await viewer.setViewportSize({width:390,height:900});await viewer.reload();await waitState(bad,'error');assert.equal(await bg(bad),'rgb(119, 85, 51)');assert.deepEqual(errors,[]);
});
