import {exerciseComposition} from './helpers/composition.js';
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
import {ICON_CHOICES,iconById} from '../../public/editor-v2/core/icon-options.js';
import {renderElementContent} from '../../public/editor-v2/core/element-content.js';
import {authoredNodeHtml} from '../../public/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';

const customIconAssetId='8b1c2e65-e46e-4764-b234-123456789abc';

test('a one-slide authored carousel exposes no-op-free controls and leaves arrow keys to the page',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let server,page;
 t.after(async()=>{
  if(server?.listening)server.closeAllConnections();
  await browser.close().catch(()=>{});
  if(server?.listening)await new Promise(done=>server.close(done));
 });
 const markup=authoredNodeHtml({id:'authored-one-slide',type:'carousel',metadata:{contentVersion:1},props:{ariaLabel:'Bevezető kép',items:[
  {src:'/one-slide.jpg',alt:'Egyetlen kép',caption:'Egy kép'}
 ]}});
 const publicRoot=resolve(import.meta.dirname,'../../public');
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/harness.html'){
   res.setHeader('content-type','text/html; charset=utf-8');
   return res.end(`<!doctype html><main id="page-content">${markup}</main><script type="module" src="/harness.js"></script>`);
  }
  if(url.pathname==='/harness.js'){
   res.setHeader('content-type','text/javascript');
   return res.end("import {initContentInteractions} from '/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';initContentInteractions(document.querySelector('#page-content'));");
  }
  const file=resolve(publicRoot,'.'+url.pathname);
  if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',extname(file)==='.js'?'text/javascript':'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(`http://127.0.0.1:${server.address().port}/harness.html`);
 const region=page.locator('.creator-carousel[role="region"]');
 await region.waitFor();
 assert.equal(await region.getAttribute('aria-label'),'Bevezető kép','the single-slide region retains the Inspector-authored name');
 const regionId=await region.getAttribute('id');
 assert.ok(regionId,'the navigable region has a DOM ID');
 const previous=page.locator('.creator-carousel-controls [data-carousel-step="-1"]');
 const next=page.locator('.creator-carousel-controls [data-carousel-step="1"]');
 assert.equal(await previous.getAttribute('aria-controls'),regionId,'the previous control identifies its carousel region');
 assert.equal(await next.getAttribute('aria-controls'),regionId,'the next control identifies its carousel region');
 assert.equal(await region.getByRole('group',{name:'1. / 1. dia'}).count(),1,'a single slide keeps a useful position label');
 assert.equal(await page.getByRole('status').textContent(),'1 / 1','a single-slide carousel announces its only item');
 assert.equal(await previous.isDisabled(),true,'a one-slide Carousel has no active previous action');
 assert.equal(await next.isDisabled(),true,'a one-slide Carousel has no active next action');
 await page.evaluate(()=>document.addEventListener('keydown',event=>{
  if(event.key==='ArrowRight')window.__singleSlideArrowDefaultPrevented=event.defaultPrevented;
 }));
 await region.focus();await region.press('ArrowRight');
 assert.equal(await page.evaluate(()=>window.__singleSlideArrowDefaultPrevented),false,
  'a one-slide Carousel does not consume a page-level arrow key for an impossible move');
});

test('a multi-slide authored carousel keeps button and keyboard navigation active',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let server,page;
 t.after(async()=>{
  if(server?.listening)server.closeAllConnections();
  await browser.close().catch(()=>{});
  if(server?.listening)await new Promise(done=>server.close(done));
 });
 const markup=authoredNodeHtml({id:'authored-two-slides',type:'carousel',metadata:{contentVersion:1},props:{ariaLabel:'Kiemelt képek',items:[
  {src:'/first.jpg',alt:'Első kép'},{src:'/second.jpg',alt:'Második kép'}
 ]}});
 const publicRoot=resolve(import.meta.dirname,'../../public');
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/harness.html'){
   res.setHeader('content-type','text/html; charset=utf-8');
   return res.end(`<!doctype html><style>.creator-carousel{display:flex;overflow-x:auto;width:300px;scroll-behavior:auto}.creator-carousel figure{box-sizing:border-box;flex:0 0 100%;width:100%;margin:0}.creator-carousel img{display:block;width:100%;height:100px}</style><main id="page-content">${markup}</main><script type="module" src="/harness.js"></script>`);
  }
  if(url.pathname==='/harness.js'){
   res.setHeader('content-type','text/javascript');
   return res.end("import {initContentInteractions} from '/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';initContentInteractions(document.querySelector('#page-content'));");
  }
  const file=resolve(publicRoot,'.'+url.pathname);
  if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',extname(file)==='.js'?'text/javascript':'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 page=await browser.newPage({viewport:{width:390,height:844}});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(`http://127.0.0.1:${server.address().port}/harness.html`);
 const region=page.locator('.creator-carousel[role="region"]');
 await region.waitFor();
 assert.equal(await region.getAttribute('aria-label'),'Kiemelt képek');
 const regionId=await region.getAttribute('id');
 assert.ok(regionId,'the navigable region has a DOM ID');
 assert.equal(await region.locator('figure').count(),2);
 const previous=page.locator('.creator-carousel-controls [data-carousel-step="-1"]');
 const next=page.locator('.creator-carousel-controls [data-carousel-step="1"]');
 assert.equal(await previous.getAttribute('aria-controls'),regionId,'the previous control identifies its carousel region');
 assert.equal(await next.getAttribute('aria-controls'),regionId,'the next control identifies its carousel region');
 assert.equal(await region.getByRole('group',{name:'1. / 2. dia'}).count(),1,'the first slide is announced as a labelled group');
 assert.equal(await region.getByRole('group',{name:'2. / 2. dia'}).count(),1,'the next slide has its own position and accessible identity');
 const status=page.getByRole('status');
 assert.equal(await status.textContent(),'1 / 2','the live position begins on the first slide');
 assert.equal(await previous.getAttribute('aria-disabled'),'true','a bounded multi-slide Carousel announces that the first slide has no predecessor');
 assert.equal(await next.isDisabled(),false,'a multi-slide Carousel keeps next available');
 const readLeft=()=>region.evaluate(track=>track.scrollLeft);
 await region.focus();await region.press('ArrowRight');
 assert.ok(await readLeft()>0,'ArrowRight advances the authored carousel');
 await page.waitForFunction(()=>document.querySelector('[data-carousel-status]')?.textContent==='2 / 2');
 assert.equal(await status.textContent(),'2 / 2','keyboard navigation announces the newly visible slide');
 assert.equal(await previous.getAttribute('aria-disabled'),'false');assert.equal(await next.getAttribute('aria-disabled'),'true','the last slide has no next destination');
 await region.press('Home');
 assert.equal(await readLeft(),0,'Home returns to the first authored slide');
 await page.waitForFunction(()=>document.querySelector('[data-carousel-status]')?.textContent==='1 / 2');
 await region.press('End');
 assert.ok(await readLeft()>0,'End advances to the last authored slide');
 await page.waitForFunction(()=>document.querySelector('[data-carousel-status]')?.textContent==='2 / 2');
 await previous.click();
 assert.equal(await readLeft(),0,'the previous button returns to the first authored slide');
 await page.waitForFunction(()=>document.querySelector('[data-carousel-status]')?.textContent==='1 / 2');
 await next.click();
 assert.ok(await readLeft()>0,'the next button advances to the second authored slide');
 await page.waitForFunction(()=>document.querySelector('[data-carousel-status]')?.textContent==='2 / 2');
 assert.equal(await status.textContent(),'2 / 2','button navigation announces the newly visible slide');
 await region.evaluate(track=>{track.parentElement.style.transform='scale(.5)';track.parentElement.style.transformOrigin='top left'});
 await region.focus();await region.press('Home');assert.equal(await readLeft(),0,'a zoomed Canvas returns to the real, unscaled first slide position');
 await region.press('ArrowRight');
 const offset=await region.evaluate(track=>({left:track.scrollLeft,end:track.scrollWidth-track.clientWidth}));
 assert.ok(offset.end>0);assert.equal(offset.left,offset.end,'a 50% transformed Canvas still scrolls one whole slide in CSS pixels');
});

test('single-open authored accordion DOM groups stay isolated for sanitization-colliding node IDs',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 const html=id=>authoredNodeHtml({id,type:'accordion',metadata:{contentVersion:1},props:{singleOpen:true,openFirst:true,items:[
  {title:'Első',text:'Első tartalom'},{title:'Második',text:'Második tartalom'}
 ]}});
 await page.setContent(`<main>${html('a/b')}${html('a?b')}</main>`);
 const groups=page.locator('.creator-accordion'),first=groups.nth(0),second=groups.nth(1);
 const names=await page.locator('.creator-accordion details').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('name')));
 assert.equal(names.length,4);assert.ok(names.every(Boolean));
 assert.equal(names[0],names[1],'details in one authored widget share a native exclusive group');
 assert.equal(names[2],names[3],'details in the other widget share a native exclusive group');
 assert.notEqual(names[0],names[2],'sanitization-colliding node IDs must map to different native groups');
 await first.locator('summary').nth(1).click();
 assert.equal(await first.locator('details[open]').count(),1,'the first widget enforces its own single-open setting');
 assert.ok(await second.locator('details').first().evaluate(node=>node.open),'opening another widget does not close this widget');
 await second.locator('summary').nth(1).click();
 assert.equal(await second.locator('details[open]').count(),1,'the second widget also enforces its own single-open setting');
 assert.ok(await first.locator('details').nth(1).evaluate(node=>node.open),'opening the second widget does not close the first widget');
});

test('structured accordion exposes its Inspector name as a public accessible group',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 const model={version:1,items:[{label:'Kérdés',content:'Válasz'}]};
 const named=renderElementContent('accordion',model,'faq',{ariaLabel:'Közösségi & <GYIK>'});
 const fallback=renderElementContent('accordion',model,'faq');
 await page.setContent(`<main>${named}${fallback}</main>`);
 assert.equal(await page.getByRole('group',{name:'Közösségi & <GYIK>'}).count(),1,
  'the actual DOM exposes the escaped Inspector label through the accessible group name');
 assert.equal(await page.getByRole('group',{name:'Részletek'}).count(),1,
  'legacy content has a useful accessible name when its optional label is absent');
 const disclosure=page.getByRole('group',{name:'Közösségi & <GYIK>'});
 const summary=disclosure.locator('summary');
 assert.equal(await summary.count(),1,'the accessible accordion group contains its authored disclosure');
 assert.equal(await disclosure.locator('details[open]').count(),1,'the first valid disclosure keeps its existing initial-open behavior');
 await summary.press('Enter');
 assert.equal(await disclosure.locator('details[open]').count(),0,'the native summary keyboard interaction closes the disclosure');
 await summary.press('Space');
 assert.equal(await disclosure.locator('details[open]').count(),1,'the native summary keyboard interaction reopens the disclosure');
});

test('structured Accordion native disclosure behavior stays unique per Page Model node',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage(),model={version:1,items:[{label:'Első',content:'Első válasz'},{label:'Második',content:'Második válasz'}]};
 const one=renderElementContent('accordion',model,'a/b',{singleOpen:true,openFirst:true});
 const two=renderElementContent('accordion',model,'a?b',{singleOpen:true,openFirst:true});
 const closed=renderElementContent('accordion',model,'closed',{singleOpen:true,openFirst:false});
 await page.setContent(`<main><section id="one">${one}</section><section id="two">${two}</section><section id="closed">${closed}</section></main>`);
 const first=page.locator('#one .visual-structured-accordion'),second=page.locator('#two .visual-structured-accordion'),none=page.locator('#closed .visual-structured-accordion');
 const names=await page.locator('details').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('name')));
 assert.equal(names.length,6);assert.ok(names.every(Boolean),'single-open controls use native, accessible disclosure grouping');
 assert.equal(names[0],names[1]);assert.equal(names[2],names[3]);assert.equal(names[4],names[5]);
 assert.notEqual(names[0],names[2],'punctuation-colliding Page Model IDs cannot cross-close another Accordion');
 assert.equal(await first.locator('details[open]').count(),1);assert.equal(await second.locator('details[open]').count(),1);
 assert.equal(await none.locator('details[open]').count(),0,'openFirst=false leaves all disclosures closed');
 await first.locator('summary').nth(1).click();
 assert.equal(await first.locator('details[open]').count(),1,'native single-open keeps exactly the selected disclosure open');
 assert.ok(await first.locator('details').nth(1).evaluate(node=>node.open));
 assert.ok(await second.locator('details').first().evaluate(node=>node.open),'opening one node does not close another node');
 await second.locator('summary').nth(1).click();
 assert.equal(await second.locator('details[open]').count(),1);
 assert.ok(await first.locator('details').nth(1).evaluate(node=>node.open),'the other node remains independent');
});

test('structured tab ARIA references stay unique across sanitization-colliding node IDs',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 const model={version:1,items:[{label:'Első',content:'Első tartalom'},{label:'Második',content:'Második tartalom'}]};
 const markup=renderElementContent('tabs',model,'node/a')+renderElementContent('tabs',model,'node?a')+
  renderElementContent('tabs',model,`node/${'x'.repeat(5000)}a`)+renderElementContent('tabs',model,`node/${'x'.repeat(5000)}b`)+
  renderElementContent('tabs',model,'a'.repeat(88))+renderElementContent('tabs',model,'a'.repeat(89));
 await page.setContent(`<main>${markup}</main>`);
 const references=await page.evaluate(()=>[...document.querySelectorAll('[data-structured-tabs]')].map(host=>{
  const tab=host.querySelector('[role="tab"]'),panelId=tab?.getAttribute('aria-controls');
  const panel=panelId?document.getElementById(panelId):null;
  return {tabId:tab?.id,panelId,tabCount:document.querySelectorAll(`#${CSS.escape(tab?.id||'')}`).length,
   panelCount:panelId?document.querySelectorAll(`#${CSS.escape(panelId)}`).length:0,
   panelBelongsToHost:Boolean(panel&&host.contains(panel)),panelLabelsTab:panel?.getAttribute('aria-labelledby')===tab?.id};
 }));
 assert.equal(references.length,6);
 assert.equal(new Set(references.map(({tabId})=>tabId)).size,6,'separate, long, and boundary node IDs produce distinct DOM IDs');
 assert.ok(references.every(({tabId,panelId})=>tabId.length<=100&&panelId.length<=100),'rendered ARIA IDs stay bounded');
 assert.deepEqual(references.map(({tabCount,panelCount,panelBelongsToHost,panelLabelsTab})=>({tabCount,panelCount,panelBelongsToHost,panelLabelsTab})),[
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true},
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true},
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true},
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true},
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true},
  {tabCount:1,panelCount:1,panelBelongsToHost:true,panelLabelsTab:true}
 ],'each public tab controls exactly one panel in its own widget and that panel names its tab');
 const firstWidget=page.locator('[data-structured-tabs]').nth(0),secondWidget=page.locator('[data-structured-tabs]').nth(1);
 await firstWidget.getByRole('tab').first().focus();
 await page.keyboard.press('Tab');
 assert.equal(await firstWidget.locator('[role="tabpanel"]').first().evaluate(el=>document.activeElement===el),true,
  'Tab leaves the first tablist for its selected text-only panel');
 await page.keyboard.press('Tab');
 assert.equal(await secondWidget.getByRole('tab').first().evaluate(el=>document.activeElement===el),true,
  'Tab continues to the next independent widget without trapping or merging tab stops');
 assert.equal(await firstWidget.getByRole('tab').first().getAttribute('aria-selected'),'true');
 assert.equal(await secondWidget.getByRole('tab').first().getAttribute('aria-selected'),'true');
});

test('public structured tabs and Accordion work through mobile-emulated touch',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let server;
 t.after(async()=>{
  if(server?.listening)server.closeAllConnections();
  await browser.close().catch(()=>{});
  if(server?.listening)await new Promise(done=>server.close(done));
 });
 const tabs=authoredNodeHtml({id:'touch-tabs',type:'tabs',metadata:{contentVersion:1},props:{items:[
  {title:'Első fül',text:'Első panel tartalma'},{title:'Második fül',text:'Második panel tartalma'}
 ]}});
 const accordion=authoredNodeHtml({id:'touch-accordion',type:'accordion',metadata:{contentVersion:1},props:{singleOpen:true,openFirst:true,items:[
  {title:'Első rész',text:'Első rész tartalma'},{title:'Második rész',text:'Második rész tartalma'}
 ]}});
 const publicRoot=resolve(import.meta.dirname,'../../public');
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/harness.html'){
   res.setHeader('content-type','text/html; charset=utf-8');
   return res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="page-content"><article data-page-node-id="touch-tabs">${tabs}</article><article data-page-node-id="touch-accordion">${accordion}</article></main><script type="module" src="/harness.js"></script>`);
  }
  if(url.pathname==='/harness.js'){
   res.setHeader('content-type','text/javascript');
   return res.end("import {initContentInteractions} from '/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';initContentInteractions(document.querySelector('#page-content'));");
  }
  const file=resolve(publicRoot,'.'+url.pathname);
  if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',extname(file)==='.js'?'text/javascript':'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(`http://127.0.0.1:${server.address().port}/harness.html`);
 const tablist=page.getByRole('tablist',{name:'Fülek'}),firstTab=tablist.getByRole('tab',{name:'Első fül'}),secondTab=tablist.getByRole('tab',{name:'Második fül'});
 await firstTab.waitFor();
 assert.equal(await firstTab.getAttribute('aria-selected'),'true');
 assert.equal(await page.getByRole('tabpanel',{name:'Első fül'}).isVisible(),true);
 assert.equal(await page.getByRole('tabpanel',{name:'Második fül'}).isVisible(),false);
 await secondTab.tap();
 assert.equal(await secondTab.getAttribute('aria-selected'),'true','touch selects the tapped public tab');
 assert.equal(await firstTab.getAttribute('aria-selected'),'false','touch leaves only one public tab selected');
 assert.equal(await page.getByRole('tabpanel',{name:'Második fül'}).isVisible(),true,'the selected touch tab reveals its labelled panel');
 assert.equal(await page.getByRole('tabpanel',{name:'Első fül'}).isVisible(),false,'the prior panel is hidden after touch selection');
 const disclosure=page.getByRole('group',{name:'Harmonika'}),details=disclosure.locator('details'),firstSummary=details.nth(0).locator('summary'),secondSummary=details.nth(1).locator('summary');
 assert.equal(await details.nth(0).evaluate(el=>el.open),true,'public Accordion starts in its authored open-first state');
 await secondSummary.tap();
 assert.equal(await details.nth(1).evaluate(el=>el.open),true,'touch opens the selected public disclosure');
 assert.equal(await details.nth(0).evaluate(el=>el.open),false,'native single-open keeps the other disclosure closed');
 await secondSummary.tap();
 assert.equal(await details.nth(1).evaluate(el=>el.open),false,'a second touch closes the open disclosure');
 await firstSummary.tap();
 assert.equal(await details.nth(0).evaluate(el=>el.open),true,'touch can reopen the other native disclosure');
});

test('structured Inspector editing survives Save, Publish and public interaction on desktop and mobile',async t=>{
 const model=createEditorState(createDocument()),pageId=model.document.activePageId;
 const root=activePage(model).rootId,ids={};
 for(const type of ['list','table','tabs','accordion','gallery','carousel']){
  execute(model,{type:'element.add',payload:{type,parentId:root,name:type}});
  ids[type]=model.selection.primaryId;
 }
 execute(model,{type:'element.add',payload:{type:'tabs',parentId:root,name:'secondary-tabs'}});
 ids.secondaryTabs=model.selection.primaryId;
 const secondaryTabsNode=activePage(model).nodes[ids.secondaryTabs];
 execute(model,{type:'element.update',payload:{nodeId:ids.secondaryTabs,patch:{props:{...secondaryTabsNode.props,contentModel:{version:1,items:[
  {label:'Külön csoport első',content:'Külön csoport első tartalma'},
  {label:'Külön csoport második',content:'Külön csoport második tartalma'}
 ]}}}}});
 execute(model,{type:'element.add',payload:{type:'tabs',parentId:root,name:'single-tab'}});
 ids.singleTabs=model.selection.primaryId;
 const singleTabsNode=activePage(model).nodes[ids.singleTabs];
 execute(model,{type:'element.update',payload:{nodeId:ids.singleTabs,patch:{props:{...singleTabsNode.props,contentModel:{version:1,items:[
  {label:'Egyetlen fül',content:'Egyetlen fül tartalma'}
 ]}}}}});
 for(const type of ['badge','quote','icon']){
  execute(model,{type:'element.add',payload:{type,parentId:root}});
  ids[type]=model.selection.primaryId;
 }
 execute(model,{type:'element.update',payload:{nodeId:ids.quote,patch:{props:{text:'Idézet első változat',attribution:'Készítő'}}}});
 execute(model,{type:'element.update',payload:{nodeId:ids.icon,patch:{props:{icon:'heart',label:'Szív ikon'}}}});
  for(const [type,props] of [
  ['image',{src:'/media/banner.jpg',alt:'Kezdőlap borítókép'}],
  ['video',{src:'/media/trailer.mp4'}],
  ['audio',{src:'/media/theme.mp3'}],
  ['heading',{text:'A fő cím',level:1}],
  ['link',{text:'Megnyitás',href:'/p/about',newWindow:true}]
 ]){
  execute(model,{type:'element.add',payload:{type,parentId:root,props,name:type}});
  ids[type]=model.selection.primaryId;
 }
 execute(model,{type:'element.update',payload:{nodeId:ids.heading,patch:{accessibility:{anchorId:'main-heading',ariaLabel:'Főcím'}}}});
 execute(model,{type:'element.update',payload:{nodeId:ids.link,patch:{states:{hover:{backgroundColor:'#123456',color:'#ffffff'},focus:{outlineColor:'#00ff00'}}}}});
 execute(model,{type:'element.add',payload:{type:'list',parentId:root,name:'Régi lista'}});
 ids.legacyList=model.selection.primaryId;
 execute(model,{type:'element.update',payload:{nodeId:ids.legacyList,patch:{props:{...activePage(model).nodes[ids.legacyList].props,
  contentModel:{version:1,ordered:false,items:['Megőrzendő első sor','Sérült sor helyőrzője','Megőrzendő harmadik sor']}}}}});
 const img=activePage(model).nodes[ids.gallery];
 execute(model,{type:'element.update',payload:{nodeId:img.id,patch:{props:{...img.props,contentModel:{version:1,items:[{src:'/media/example.jpg',alt:'Próbakép',caption:'Tesztkép'},{src:'/media/second.jpg',alt:'Második kép',caption:'Második kép leírása'}]}}}}});
 const carouselNode=activePage(model).nodes[ids.carousel];
 execute(model,{type:'element.update',payload:{nodeId:carouselNode.id,patch:{props:{...carouselNode.props,contentModel:{...carouselNode.props.contentModel,items:carouselNode.props.contentModel.items.map((item,index)=>index===0?{...item,src:'/media/carousel.jpg',alt:'Kezdő dia'}:item)}}}}});
 const initialAccessibleNames={table:'Korábbi táblázat',tabs:'Korábbi tartalomfülek',gallery:'Korábbi képtár',carousel:'Korábbi lapozó'};
 for(const [type,label] of Object.entries(initialAccessibleNames)){
  const node=activePage(model).nodes[ids[type]];
  execute(model,{type:'element.update',payload:{nodeId:node.id,patch:{props:{...node.props,ariaLabel:label}}}});
 }
 const expectedModels=Object.fromEntries(['list','table','tabs','accordion','gallery','carousel'].map(type=>[type,structuredClone(activePage(model).nodes[ids[type]].props.contentModel)]));
 expectedModels.secondaryTabs=structuredClone(activePage(model).nodes[ids.secondaryTabs].props.contentModel);
 const initialModels=structuredClone(expectedModels);
 let draft=structuredClone(model.document),published=structuredClone(model.document),version=1;
 const posts=[],mediaRequests=[];
 const rootDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id')){mediaRequests.push(url.search);return json({ok:true,data:{assets:[{id:customIconAssetId,name:'Egyedi lila ikon.svg',mimeType:'image/svg+xml',altText:'',caption:'',previewUrl:'/api/admin/media?id='+customIconAssetId}],nextCursor:null}});}
  if(url.pathname==='/api/admin/media'&&url.searchParams.get('id')===customIconAssetId){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="#8b5cf6" d="M2 2h20v20H2z"/></svg>');}
  if(url.pathname==='/media/'+customIconAssetId){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="#8b5cf6" d="M2 2h20v20H2z"/></svg>');}
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname;
  const file=resolve(rootDir,'.'+path);
  if(!file.startsWith(rootDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const base='http://127.0.0.1:'+server.address().port;
 const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage();
 // Multiple structural field and public-page assertions run at two widths.
 // Leave room for the long serial suite to schedule Chromium interactions.
 editor.setDefaultTimeout(15000);viewer.setDefaultTimeout(15000);
 const errors=[];editor.on('pageerror',e=>errors.push('editor:'+e.message));viewer.on('pageerror',e=>errors.push('public:'+e.message));
 await editor.goto(base+'/editor-v2/index.html');
 const appScriptUrl=new URL(await editor.locator('script[type="module"][src*="/editor-v2/app.js"]').getAttribute('src'),base);
 assert.ok(appScriptUrl.searchParams.get('v'),'the Editor entry module is cache-busted so browsers load updated runtime imports');
 const select=async id=>{
  await editor.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 };
 await editor.locator('.node[data-node-id="'+ids.list+'"]').evaluate(el=>el.click());
 await editor.locator('.node[data-node-id="'+ids.table+'"]').evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:true})));
 const multi=editor.locator('.multi-inspector');
 await multi.waitFor({state:'attached'});
 assert.match(await multi.locator('h3').textContent(),/2 elem/);
 await multi.locator('.multi-inspector-field input[type=color]').first().evaluate(el=>{el.value='#112233';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal(posts.length,0,'bulk edit does not publish or save automatically');
  await select(ids.quote);
 await editor.locator('.field textarea').last().fill('Egyedi idézet új változat');
 await editor.locator('.field textarea').last().press('Tab');
 const finalBadge='Végleges címke <img src=x onerror=alert(1)>',finalQuote='Végleges idézet\nMásodik sor',finalAttribution='Új szerző',finalIcon='Egyedi ikon " onload="alert(1)';
 for(const width of [390,1366]){
  await editor.setViewportSize({width,height:900});
  for(const [type,label,part,attribute,before,final] of [
   ['badge','Címke szövege','.basic-element-preview',undefined,width===390?'Címke':finalBadge+' mobil',finalBadge+(width===390?' mobil':'')],
   ['quote','Idézet szövege','.visual-quote p',undefined,width===390?'Egyedi idézet új változat':finalQuote+' mobil',finalQuote+(width===390?' mobil':'')],
   ['quote','Forrás vagy szerző','.visual-quote cite',undefined,width===390?'Készítő':finalAttribution+' mobil',finalAttribution+(width===390?' mobil':'')],
   ['icon','Ikon leírása','.visual-icon','aria-label',width===390?'Szív ikon':finalIcon+' mobil',finalIcon+(width===390?' mobil':'')]
  ]){
   await select(ids[type]);
   const basic=editor.locator('.basic-content-inspector'),input=basic.getByRole('textbox',{name:label,exact:true});
   const basicRoute=await input.evaluate(el=>{const route=el.closest('[data-inspector-command]');return route&&{command:route.dataset.inspectorCommand,key:route.dataset.inspectorKey}});
   const basicKey=type==='badge'?'props.text':type==='quote'?(label==='Idézet szövege'?'props.text':'props.attribution'):'props.label';
   assert.deepEqual(basicRoute,{command:'element.update',key:basicKey},`${type}.${label} exposes its exact basic content route`);
   await exerciseComposition({page:editor,input,selector:`.node[data-node-id="${ids[type]}"] `+part,attribute,before,final,posts,restart:true,attemptBlocked:type==='icon'?async()=>{const picker=basic.getByRole('combobox',{name:'Ikon',exact:true});await picker.selectOption('star');assert.equal(await picker.inputValue(),'heart','a glyph change cannot discard a composing label');}:undefined,otherInput:type==='quote'?basic.getByRole('textbox',{name:label==='Idézet szövege'?'Forrás vagy szerző':'Idézet szövege',exact:true}):undefined}).catch(error=>{assert.equal(posts.length,0,'unfinished basic content composition cannot reach the Editor API');throw error;});
  }
 }
 const finalAccessibleNames={table:'Játékstatisztikák & <eredmények>',tabs:'Csatorna & <témák>',gallery:'Műhelyem & képei <nyilvános>',carousel:'Kiemelt stream-pillanatok'};
 const accessibleSelectors={table:'.visual-structured-table-scroll',tabs:'[role="tablist"]',gallery:'[role="region"]',carousel:'[role="region"]'};
 for(const [type,previous] of Object.entries(initialAccessibleNames)){
  await select(ids[type]);
  const panel=editor.locator('.structured-inspector'),label=panel.getByRole('textbox',{name:'Akadálymentes elnevezés',exact:true});
  const route=await label.evaluate(el=>{const owner=el.closest('[data-inspector-command]');return {command:owner?.dataset.inspectorCommand,key:owner?.dataset.inspectorKey}});
  assert.deepEqual(route,{command:'element.update',key:'props.ariaLabel'},`${type} accessible name uses the normal Page Model update route`);
  assert.equal(await label.inputValue(),previous,'existing accessible names remain editable without being moved into contentModel');
  const final=finalAccessibleNames[type],target=`.node[data-node-id="${ids[type]}"] ${accessibleSelectors[type]}`;
  await exerciseComposition({page:editor,input:label,selector:target,attribute:'aria-label',before:previous,final,posts,restart:true})
   .catch(error=>{assert.equal(posts.length,0,'unfinished accessible-name composition cannot reach the Editor API');throw error;});
  const canvasRoot=editor.locator(`.node[data-node-id="${ids[type]}"]`),canvas=canvasRoot.locator(accessibleSelectors[type]);
  assert.equal(await canvas.count(),1,`the canvas renders a named structured region; canvas=${await canvasRoot.innerHTML()}`);
  assert.equal(await canvas.getAttribute('aria-label'),final,'the editor canvas exposes the authored accessible name immediately');
  assert.equal(posts.length,0,'accessible-name edits remain a local draft until explicit Save');
 }
 await select(ids.accordion);
 const accordionInspector=editor.locator('.structured-inspector'),singleOpen=accordionInspector.getByRole('checkbox',{name:'Egyszerre csak egy nyitott rész',exact:true}),openFirst=accordionInspector.getByRole('checkbox',{name:'Első rész kezdetben nyitva',exact:true});
 const inspectorRoute=async control=>control.evaluate(el=>{const owner=el.closest('[data-inspector-command]');return {command:owner?.dataset.inspectorCommand,key:owner?.dataset.inspectorKey}});
 assert.deepEqual(await inspectorRoute(singleOpen),{command:'element.update',key:'props.singleOpen'});
 assert.deepEqual(await inspectorRoute(openFirst),{command:'element.update',key:'props.openFirst'});
 assert.equal(await singleOpen.isChecked(),false,'single-open stays opt-in on legacy structured nodes');
 assert.equal(await openFirst.isChecked(),true,'the prior first-open default remains visible in the Inspector');
 await singleOpen.check();await openFirst.uncheck();
 assert.equal(await editor.locator(`.node[data-node-id="${ids.accordion}"] .visual-structured-accordion details[open]`).count(),0,
  'disabling first-open immediately closes all disclosures in the Editor Canvas');
 await openFirst.check();
 const editorAccordion=editor.locator(`.node[data-node-id="${ids.accordion}"] .visual-structured-accordion`);
 assert.equal(await editorAccordion.locator('details[open]').count(),1,'re-enabling first-open updates the Canvas without a reload');
 assert.equal(posts.length,0,'Accordion behavior stays a local draft until Save');
 assert.equal(draft.pages[pageId].nodes[ids.accordion].props.singleOpen,undefined,'local toggle does not write to the API draft before Save');
 await select(ids.icon);
 const iconPicker=editor.locator('.basic-content-inspector').getByRole('combobox',{name:'Ikon',exact:true});
 const iconSearch=editor.locator('.basic-content-inspector').getByRole('searchbox',{name:'Ikon keresése',exact:true});
 const iconPreview=editor.locator('.basic-content-inspector .icon-choice-preview');
 const selectedIconId=await iconPicker.inputValue(),initialIcon=ICON_CHOICES.find(icon=>icon.id===selectedIconId);
 assert.deepEqual(await iconPicker.evaluate(el=>{const route=el.closest('[data-inspector-command]');return {command:route?.dataset.inspectorCommand,key:route?.dataset.inspectorKey}}),{command:'element.update',key:'props.icon'});
 assert.equal(await iconPreview.getAttribute('aria-label'),`Ikon előnézete: ${initialIcon.label}`);
 assert.equal(await iconPreview.locator('.icon-choice-preview-glyph').textContent(),initialIcon.glyph);
 await iconSearch.fill('email');
 assert.deepEqual((await iconPicker.locator('option').evaluateAll(options=>options.filter(option=>option.value).map(option=>option.value))).sort(),[await iconPicker.inputValue(),'mail'].sort(),'icon search matches stable IDs and keeps the selection control keyboard-native');
 assert.equal(await iconPreview.getAttribute('aria-label'),`Ikon előnézete: ${initialIcon.label}`,'search filtering does not change the authored preview');
 await iconSearch.fill('kapcsolat');
 assert.deepEqual((await iconPicker.locator('option').evaluateAll(options=>options.filter(option=>option.value).map(option=>option.value))).sort(),[...ICON_CHOICES.filter(icon=>icon.category==='Kapcsolat').map(icon=>icon.id),await iconPicker.inputValue()].sort(),'icon search also filters by category and preserves the current icon');
 await iconSearch.fill('nincs ilyen');
 assert.equal(await iconSearch.getAttribute('aria-description'),'0 ikon található.','no-result search is announced without changing the current icon');
 await iconSearch.fill('');
 for(const width of [390,1366]){
  await editor.setViewportSize({width,height:900});
  assert.deepEqual(await iconPicker.locator('option').evaluateAll(options=>options.map(option=>({id:option.value,label:option.textContent}))),
   ICON_CHOICES.map(({id,label})=>({id,label})),
   'the Icon Inspector exposes exactly the canonical, server-validated icon registry');
  for(const choice of ICON_CHOICES){
   await iconPicker.selectOption(choice.id);
   assert.equal(await iconPreview.getAttribute('aria-label'),`Ikon előnézete: ${choice.label}`);
   assert.equal(await iconPreview.locator('.icon-choice-preview-glyph').textContent(),choice.glyph);
   assert.equal(await editor.locator('.node[data-node-id="'+ids.icon+'"] .visual-icon').textContent(),choice.glyph,
    `selecting ${choice.id} renders the same registered glyph on the canvas at ${width}px`);
  }
 }
 const lastIcon=ICON_CHOICES.at(-1),previousIcon=ICON_CHOICES.at(-2);
 assert.equal(await editor.locator('.basic-content-inspector').getByRole('textbox',{name:'Ikon leírása'}).inputValue(),finalIcon,'glyph selection preserves the freshly edited accessible label');
 await editor.keyboard.press('Control+z');assert.equal(await iconPicker.inputValue(),previousIcon.id);
 await editor.keyboard.press('Control+Shift+z');assert.equal(await iconPicker.inputValue(),lastIcon.id);
 const iconAssetPicker=editor.locator('.basic-content-inspector .editor-media-picker');
 const iconMediaOpen=iconAssetPicker.getByRole('button',{name:'Médiatár megnyitása'});
 await iconMediaOpen.click();
 const customIconChoice=iconAssetPicker.getByRole('button',{name:'Egyedi lila ikon.svg kiválasztása',exact:true});
 await customIconChoice.waitFor();
 assert.ok(mediaRequests.some(query=>new URLSearchParams(query).get('mime')==='image'),'the picker uses the Media API image-family filter before client-side SVG MIME validation');
 assert.equal(await posts.length,0,'opening the SVG picker and loading metadata does not save or publish');
 await customIconChoice.click();
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).getAttribute('src'),`/api/admin/media?id=${customIconAssetId}`,
  'selecting an allowed media-library SVG immediately previews the canonical asset reference in the Editor');
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).getAttribute('aria-hidden'),'true');
 assert.equal(await editor.locator('.basic-content-inspector').getByRole('textbox',{name:'Ikon leírása',exact:true}).inputValue(),finalIcon,
  'the custom SVG stays decorative while the separate authored icon label supplies its accessible name');
 assert.equal(posts.length,0,'custom SVG selection remains a local Page Model draft until explicit Save');
 await editor.keyboard.press('Control+z');
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).count(),0,'Undo restores the previous registered glyph');
 await editor.keyboard.press('Control+Shift+z');
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).getAttribute('src'),`/api/admin/media?id=${customIconAssetId}`,'Redo restores the canonical SVG asset reference');
 await iconPicker.selectOption(lastIcon.id);
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).count(),0,'choosing a registered glyph clears the custom SVG reference');
 assert.equal(posts.length,0,'switching between custom and registered icons stays in the local draft');
 await iconAssetPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await iconAssetPicker.getByRole('button',{name:'Egyedi lila ikon.svg kiválasztása',exact:true}).click();
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).getAttribute('src'),`/api/admin/media?id=${customIconAssetId}`,'the SVG can be selected again after a built-in icon');
  await select(ids.tabs);
 assert.equal(await editor.locator('.structured-inspector h3').textContent(),'Fülek');
 const first=editor.locator('.structured-item').first();
 await first.getByLabel('Fül neve',{exact:true}).fill('Bemutatkozás');
 await first.getByLabel('Fül neve',{exact:true}).press('Tab');
 assert.equal(draft.pages[pageId].nodes[ids.tabs].props.contentModel.items[0].label,'Első fül','draft snapshot is unchanged before Save');
 expectedModels.tabs.items[0].label='Bemutatkozás';
 const structuredFields=[
   ['list',0,'Szöveg',null,'.visual-structured-list li:first-child'],
   ['table',0,'Oszlop 1',0,'.visual-structured-table th:first-child'],
   ['table',1,'Oszlop 2',1,'.visual-structured-table tbody tr:first-child td:nth-child(2)'],
   ['tabs',0,'Fül neve','label','[role="tab"]:first-child'],
   ['tabs',0,'Tartalom','content','[role="tabpanel"]:not([hidden])'],
   ['accordion',0,'Cím','label','.visual-structured-accordion details:first-child summary'],
   ['accordion',0,'Tartalom','content','.visual-structured-accordion details:first-child .visual-structured-panel'],
   ['gallery',0,'Kép URL','src','.visual-gallery-thumb:first-child img','src'],
   ['gallery',0,'Kép leírása (alt)','alt','.visual-gallery-thumb:first-child img','alt'],
   ['gallery',0,'Képaláírás','caption','.visual-gallery-thumb:first-child span'],
   ['carousel',0,'Cím','label','.visual-carousel-slide:first-child h3'],
   ['carousel',0,'Tartalom','content','.visual-carousel-slide:first-child p'],
   ['carousel',0,'Kép URL (opcionális)','src','.visual-carousel-slide:first-child img','src'],
   ['carousel',0,'Kép leírása','alt','.visual-carousel-slide:first-child img','alt']
 ];
 for(const width of [390,1366]){
  await editor.setViewportSize({width,height:900});
  for(const [type,rowIndex,label,key,selector,attribute] of structuredFields){
   await select(ids[type]);const panel=editor.locator('.structured-inspector'),row=panel.locator('.structured-item').nth(rowIndex),input=row.getByRole('textbox',{name:label,exact:true});
   const expectedKey=type==='table'?'props.contentModel.rows[][]':type==='list'?'props.contentModel.items[]':`props.contentModel.items[].${key}`;
   const fieldRoute=await input.evaluate(el=>{const route=el.closest('[data-inspector-command]');return route&&{command:route.dataset.inspectorCommand,key:route.dataset.inspectorKey}});
   assert.deepEqual(fieldRoute,{command:'element.update',key:expectedKey},`${type}.${label} exposes its full nested content-model route`);
   const actionRoutes=await panel.locator('button[data-inspector-command]').evaluateAll(buttons=>buttons.map(button=>({command:button.dataset.inspectorCommand,key:button.dataset.inspectorKey})));
   assert.ok(actionRoutes.length>0&&actionRoutes.every(route=>route.command==='element.update'&&route.key===`props.contentModel.${type==='table'?'rows':'items'}`),`${type} structural actions expose their content-model array route`);
   if(type==='list')assert.deepEqual(await panel.getByRole('checkbox',{name:'Számozott lista'}).evaluate(el=>{const route=el.closest('[data-inspector-command]');return {command:route?.dataset.inspectorCommand,key:route?.dataset.inspectorKey}}),{command:'element.update',key:'props.contentModel.ordered'});
   const before=await input.inputValue(),final=key==='src'?`/media/${type}-${width}.svg`:`Végleges ${type} ${String(key)} ${width} <img>`;
   await exerciseComposition({page:editor,input,selector:`.node[data-node-id="${ids[type]}"] `+selector,attribute,before,final,posts,restart:true,attemptBlocked:async()=>{
    const count=await panel.locator('.structured-item').count();
    if(type==='table'){
     const fields=await panel.locator('.structured-input').count();await panel.getByRole('button',{name:'＋ Oszlop',exact:true}).click();assert.equal(await panel.locator('.structured-input').count(),fields);
     await panel.getByRole('button',{name:'− Utolsó oszlop',exact:true}).click();assert.equal(await panel.locator('.structured-input').count(),fields,'the composing column cannot be removed');
     await panel.getByRole('button',{name:'＋ Sor',exact:true}).click();await panel.locator('.structured-item').nth(1).getByRole('button',{name:'Sor törlése',exact:true}).click();
    }else{
     await panel.getByRole('button',{name:'＋ Új elem',exact:true}).click();
     const first=panel.locator('.structured-item').first();await first.getByRole('button',{name:'↓ Le',exact:true}).click();await first.getByRole('button',{name:'× Törlés',exact:true}).click();
     if(type==='list'){const ordered=panel.getByRole('checkbox',{name:'Számozott lista'});await ordered.click();assert.equal(await ordered.isChecked(),false);}
    }
    assert.equal(await panel.locator('.structured-item').count(),count,'structural edits cannot discard a composing row');
   },otherInput:type==='table'?row.getByRole('textbox',{name:label==='Oszlop 1'?'Oszlop 2':'Oszlop 1',exact:true}):['tabs','accordion','carousel'].includes(type)?row.getByRole('textbox',{name:label==='Tartalom'?(type==='tabs'?'Fül neve':'Cím'):'Tartalom',exact:true}):undefined}).catch(error=>{assert.equal(posts.length,0,'unfinished structured content composition cannot reach the Editor API');throw error;});
   if(type==='table')expectedModels.table.rows[rowIndex][key]=final;
   else if(type==='list')expectedModels.list.items[rowIndex]=final;
   else expectedModels[type].items[rowIndex][key]=final;
  }
 }
 const expectFocus=async target=>{
  await target.waitFor();await editor.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  assert.equal(await target.evaluate(el=>el===document.activeElement),true,'keyboard structural action restores the intended Inspector control');
 };
 const keyboard=async button=>{await button.focus();await button.press('Enter');};
 for(const width of [390,1366])for(const type of Object.keys(expectedModels)){
  await editor.setViewportSize({width,height:900});await select(ids[type]);const panel=editor.locator('.structured-inspector'),rows=panel.locator('.structured-item');
  const cell=(row,col=0)=>rows.nth(row).locator('.structured-input input,.structured-input textarea').nth(col);
  if(type==='table'){
   await keyboard(panel.getByRole('button',{name:'＋ Oszlop',exact:true}));await expectFocus(cell(0,2));
   await keyboard(panel.getByRole('button',{name:'− Utolsó oszlop',exact:true}));await expectFocus(cell(0,1));
   await keyboard(panel.getByRole('button',{name:'＋ Sor',exact:true}));await expectFocus(cell(2));
   await keyboard(rows.last().getByRole('button',{name:'Sor törlése',exact:true}));await expectFocus(cell(1));
   await keyboard(rows.last().getByRole('button',{name:'Sor törlése',exact:true}));await expectFocus(cell(0));
   await editor.keyboard.press('Control+z');assert.equal(await rows.count(),2,'the protected header survives deletion of the last data row');
   const originalRow=await cell(1).inputValue();
   await keyboard(rows.first().getByRole('button',{name:'＋ Sor alá',exact:true}));
   await expectFocus(cell(1));assert.equal(await rows.count(),3,'table insert adds a data row under the header');
   await cell(1).fill('Beszúrt próbasor');
   assert.equal(await rows.nth(1).getByRole('button',{name:'↑ Sor fel',exact:true}).isDisabled(),true,
    'the first data row cannot move ahead of the protected header');
   await keyboard(rows.nth(1).getByRole('button',{name:'↓ Sor le',exact:true}));
   await expectFocus(rows.nth(2).getByRole('button',{name:'↑ Sor fel',exact:true}));
   assert.equal(await cell(2).inputValue(),'Beszúrt próbasor','moving down preserves the row cells');
   await keyboard(rows.nth(2).getByRole('button',{name:'↑ Sor fel',exact:true}));
   await expectFocus(rows.nth(1).getByRole('button',{name:'↓ Sor le',exact:true}));
   assert.equal(await cell(1).inputValue(),'Beszúrt próbasor','moving up preserves the row cells');
   await keyboard(rows.nth(1).getByRole('button',{name:'Sor törlése',exact:true}));
   await expectFocus(cell(1));
   assert.equal(await rows.count(),2,'deleting inserted data restores the original row count');
   assert.equal(await cell(1).inputValue(),originalRow,'header and existing data must survive insert/reorder/delete');
  }else{
   const originalCount=expectedModels[type].items.length;
   await keyboard(panel.getByRole('button',{name:'＋ Új elem',exact:true}));await expectFocus(cell(originalCount));
   await keyboard(rows.last().getByRole('button',{name:'× Törlés',exact:true}));await expectFocus(cell(originalCount-1));
   await keyboard(rows.first().getByRole('button',{name:'↓ Le',exact:true}));await expectFocus(rows.nth(1).getByRole('button',{name:originalCount===2?'↑ Fel':'↓ Le',exact:true}));
   await keyboard(rows.nth(1).getByRole('button',{name:'↑ Fel',exact:true}));await expectFocus(rows.first().getByRole('button',{name:'↓ Le',exact:true}));
   if(type==='list'){
    await keyboard(rows.first().getByRole('button',{name:'↓ Le',exact:true}));await expectFocus(rows.nth(1).getByRole('button',{name:'↓ Le',exact:true}));
    await keyboard(rows.nth(1).getByRole('button',{name:'↓ Le',exact:true}));await expectFocus(rows.last().getByRole('button',{name:'↑ Fel',exact:true}));
    await keyboard(rows.last().getByRole('button',{name:'↑ Fel',exact:true}));await expectFocus(rows.nth(1).getByRole('button',{name:'↑ Fel',exact:true}));
    await keyboard(rows.nth(1).getByRole('button',{name:'↑ Fel',exact:true}));await expectFocus(rows.first().getByRole('button',{name:'↓ Le',exact:true}));
    for(const index of [1,0,2]){
     await keyboard(rows.nth(index).getByRole('button',{name:'× Törlés',exact:true}));await expectFocus(cell(Math.min(index,1)));
     await editor.keyboard.press('Control+z');assert.equal(await rows.count(),3,'Undo restores the full original list');
    }
    const ordered=panel.getByRole('checkbox',{name:'Számozott lista'});await ordered.check();await ordered.uncheck();
   }
  }
 }
 // Persist a genuine row insertion and reorder through the separate Save and
 // Publish API calls, rather than undoing every structural change before Save.
 await select(ids.table);
 const tableInspector=editor.locator('.structured-inspector'),tableRows=tableInspector.locator('.structured-item');
 await keyboard(tableRows.last().getByRole('button',{name:'＋ Sor alá',exact:true}));
 assert.equal(await tableRows.count(),3,'insert below existing table data row');
 await tableRows.nth(2).getByRole('textbox',{name:'Oszlop 1',exact:true}).fill('További játék');
 await tableRows.nth(2).getByRole('textbox',{name:'Oszlop 2',exact:true}).fill('77');
 await keyboard(tableRows.nth(2).getByRole('button',{name:'↑ Sor fel',exact:true}));
 assert.equal(await tableRows.nth(1).getByRole('textbox',{name:'Oszlop 1',exact:true}).inputValue(),'További játék');
 await editor.keyboard.press('Control+z');
 assert.equal(await tableRows.nth(2).getByRole('textbox',{name:'Oszlop 1',exact:true}).inputValue(),'További játék',
  'Undo restores the previous table row order');
 await editor.keyboard.press('Control+Shift+z');
 assert.equal(await tableRows.nth(1).getByRole('textbox',{name:'Oszlop 1',exact:true}).inputValue(),'További játék',
  'Redo restores the moved table row without changing its values');
 await keyboard(tableRows.nth(1).getByRole('button',{name:'↓ Sor le',exact:true}));
 assert.equal(await tableRows.nth(2).getByRole('textbox',{name:'Oszlop 2',exact:true}).inputValue(),'77',
  'reordered row keeps the second column on the moved record');
 expectedModels.table.rows.push(['További játék','77']);
 await keyboard(tableInspector.getByRole('button',{name:'＋ Oszlop',exact:true}));
 assert.equal(await tableRows.nth(0).locator('.structured-input').count(),3,'adding a column gives the header a third cell');
 const thirdColumnValues=['Platform','PC','Konzol'];
 const rowCount=await tableRows.count();
 for(let row=0;row<rowCount;row++){
  const third=tableRows.nth(row).getByRole('textbox',{name:'Oszlop 3',exact:true});
  assert.equal(await third.inputValue(),'','new table cells start empty without shifting existing cells');
  await third.fill(thirdColumnValues[row]);
  expectedModels.table.rows[row].push(thirdColumnValues[row]);
 }
 await select(ids.tabs);
 const limited=editor.locator('.structured-item').first().getByRole('textbox',{name:'Fül neve',exact:true});
 await limited.fill('x'.repeat(120));await limited.press('y');assert.equal(await limited.inputValue(),'x'.repeat(120),'native editing stops at the canonical boundary');
 assert.equal(await editor.locator(`.node[data-node-id="${ids.tabs}"] [role="tab"]`).first().textContent(),'x'.repeat(120));
 await editor.keyboard.press('Control+z');assert.equal(await limited.inputValue(),expectedModels.tabs.items[0].label);
 await editor.locator('#save').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);
 assert.equal(draft.pages[pageId].nodes[ids.accordion].props.singleOpen,true,'Save persists the native single-open behavior');
 assert.equal(draft.pages[pageId].nodes[ids.accordion].props.openFirst,true,'Save persists the explicit initial disclosure behavior');
 assert.equal(published.pages[pageId].nodes[ids.accordion].props.singleOpen,undefined,'Save keeps the previous published Accordion intact');
 assert.equal(published.pages[pageId].nodes[ids.tabs].props.contentModel.items[0].label,'Első fül');
 assert.equal(draft.pages[pageId].nodes[ids.tabs].props.contentModel.items[0].label,expectedModels.tabs.items[0].label);
 for(const type of Object.keys(expectedModels)){assert.deepEqual(draft.pages[pageId].nodes[ids[type]].props.contentModel,expectedModels[type],'all fresh fields and untouched rows survive structural operations');assert.deepEqual(published.pages[pageId].nodes[ids[type]].props.contentModel,initialModels[type],'Save cannot alter any published structured model');}
 assert.equal(draft.pages[pageId].nodes[ids.badge].props.text,finalBadge);
 assert.equal(draft.pages[pageId].nodes[ids.quote].props.text,finalQuote);
 assert.equal(draft.pages[pageId].nodes[ids.quote].props.attribution,finalAttribution);
 assert.equal(draft.pages[pageId].nodes[ids.icon].props.label,finalIcon);
 assert.equal(draft.pages[pageId].nodes[ids.icon].props.icon,lastIcon.id);
 assert.equal(draft.pages[pageId].nodes[ids.icon].props.iconAssetId,customIconAssetId,'Save persists the stable custom SVG asset ID alongside the accessible label');
 for(const [type,label] of Object.entries(finalAccessibleNames))assert.equal(draft.pages[pageId].nodes[ids[type]].props.ariaLabel,label,`${type} accessible name is stored in draft props`);
 for(const [type,label] of Object.entries(initialAccessibleNames))assert.equal(published.pages[pageId].nodes[ids[type]].props.ariaLabel,label,`Save must preserve the previously published ${type} accessible name`);
 await viewer.goto(base+'/p/test');
 assert.equal(await viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] tbody tr').count(),1,
   'draft Save must not make the new table row public before a separate Publish');
 assert.equal(await viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] th').count(),2,
  'draft Save must not expose a new table column before a separate Publish');
 assert.equal(await viewer.locator('.visual-badge[data-node-id="'+ids.badge+'"]').textContent(),'Címke','Save cannot expose the new badge');
 assert.match(await viewer.locator('blockquote[data-node-id="'+ids.quote+'"]').textContent(),/Idézet első változat/);
 assert.equal(await viewer.locator('.visual-icon[data-node-id="'+ids.icon+'"]').getAttribute('aria-label'),'Szív ikon');
 for(const [type,previous] of Object.entries(initialAccessibleNames))
  assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${ids[type]}"] ${accessibleSelectors[type]}`).getAttribute('aria-label'),previous,`Save alone must not publish the ${type} accessible name`);
 await editor.reload();
 for(const [type,label,value] of [['badge','Címke szövege',finalBadge],['quote','Idézet szövege',finalQuote],['quote','Forrás vagy szerző',finalAttribution],['icon','Ikon leírása',finalIcon]]){
  await select(ids[type]);assert.equal(await editor.locator('.basic-content-inspector').getByRole('textbox',{name:label,exact:true}).inputValue(),value);
 }
 assert.equal(await editor.locator('.basic-content-inspector').getByRole('combobox',{name:'Ikon',exact:true}).inputValue(),lastIcon.id,
  'the last canonical registry choice survives draft Save and Editor reload');
 assert.equal(await editor.locator(`.node[data-node-id="${ids.icon}"] .visual-custom-icon`).getAttribute('src'),`/api/admin/media?id=${customIconAssetId}`,
  'the selected SVG reference and its Inspector preview survive Editor reload');
 for(const [type,rowIndex,label,key] of structuredFields){
  await select(ids[type]);const value=type==='table'?expectedModels.table.rows[rowIndex][key]:type==='list'?expectedModels.list.items[rowIndex]:expectedModels[type].items[rowIndex][key];
  assert.equal(await editor.locator('.structured-item').nth(rowIndex).getByRole('textbox',{name:label,exact:true}).inputValue(),value,'saved structured fields survive editor reload');
 }
 for(const [type,label] of Object.entries(finalAccessibleNames)){await select(ids[type]);assert.equal(await editor.locator('.structured-inspector').getByRole('textbox',{name:'Akadálymentes elnevezés',exact:true}).inputValue(),label,`${type} accessible name survives a draft reload`)}
 await select(ids.table);
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.structured-input').length)),[3,3,3],
  'the added table column and every row cell survive Save and a fresh Editor load');
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.structured-input')[2].querySelector('input,textarea').value)),
  thirdColumnValues,'the new column header and data remain attached to their rows after reload');
 await editor.locator('#publish').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);
 await viewer.goto(base+'/p/test');
 for(const [type,label] of Object.entries(finalAccessibleNames))assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${ids[type]}"] ${accessibleSelectors[type]}`).getAttribute('aria-label'),label,`separate Publish exposes the ${type} accessible name to the public renderer`);
 assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${ids.table}"] .visual-structured-table`).getAttribute('aria-label'),finalAccessibleNames.table,
  'the authored table itself has an accessible name in addition to its scroll region');
 assert.equal(await viewer.getByRole('table',{name:finalAccessibleNames.table,exact:true}).count(),1,
  'assistive technology can identify the table by its authored name');
 const publishedSources=await viewer.evaluate(async()=>{
  const {safeMediaUrl,safePublishedMediaUrl,validateElementContent,renderElementContent}=await import('/editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2');
  const sources=[
   '/api/%61dmin/media?id=00000000-0000-4000-8000-000000000123',
   '/%2fapi%2fadmin%2fmedia?id=00000000-0000-4000-8000-000000000123',
   '/%252fapi%252fadmin%252fmedia?id=00000000-0000-4000-8000-000000000123',
   '/%255capi%255cadmin%255cmedia?id=00000000-0000-4000-8000-000000000123',
   '/%2561pi%252fadmin%252fmedia?id=00000000-0000-4000-8000-000000000123',
   '/%25252561pi%2525252fadmin%2525252fmedia?id=00000000-0000-4000-8000-000000000123'
  ];
  let overNestedRoute='/api/admin/media?id=00000000-0000-4000-8000-000000000123';
  for(let layer=0;layer<11;layer++)overNestedRoute='/'+overNestedRoute.slice(1).replace(/%/g,'%25').replace(/^a/i,'%61');
  sources.push(overNestedRoute);
  return sources.map(src=>{
   const gallery={version:1,items:[{src,alt:'Privát fotó',caption:''}]};
   const carousel={version:1,items:[{src,label:'Dia',content:'Tartalom',alt:'Privát fotó'}]};
   return {src,editorSource:safeMediaUrl(src),publicSource:safePublishedMediaUrl(src),
    galleryError:validateElementContent('gallery',gallery),carouselError:validateElementContent('carousel',carousel),
    galleryHtml:renderElementContent('gallery',gallery,'g-private'),carouselHtml:renderElementContent('carousel',carousel,'c-private')};
  });
 });
 for(const result of publishedSources){
  assert.equal(result.editorSource,result.src,'the authenticated Editor can still inspect the legacy value');
  assert.equal(result.publicSource,'','private preview route is never an accepted public media source');
  assert.equal(result.galleryError,'INVALID_GALLERY_IMAGE');
  assert.equal(result.carouselError,'INVALID_CAROUSEL_IMAGE');
  assert.doesNotMatch(result.galleryHtml,/<img[^>]*src=/);
  assert.doesNotMatch(result.carouselHtml,/<img[^>]*src=/);
  assert.doesNotMatch(result.galleryHtml,/data-lightbox-src=/);
  assert.doesNotMatch(result.carouselHtml,/data-lightbox-src=/);
 }
 for(const [type,rowIndex,label,key,selector,attribute] of structuredFields){
  const value=type==='table'?expectedModels.table.rows[rowIndex][key]:type==='list'?expectedModels.list.items[rowIndex]:expectedModels[type].items[rowIndex][key];
  const target=viewer.locator(`.visual-editor-node[data-node-id="${ids[type]}"] `+selector);
  assert.equal(attribute?await target.getAttribute(attribute):await target.textContent(),value,'published content equals the saved model');
 }
 const quote=viewer.locator('blockquote[data-node-id="'+ids.quote+'"]');
 assert.match(await quote.textContent(),/Végleges idézet/);
 assert.equal(await quote.locator('cite').textContent(),finalAttribution);
 assert.equal(await viewer.locator('span.visual-badge[data-node-id="'+ids.badge+'"]').count(),1);
 assert.equal(await viewer.locator('span.visual-icon[data-node-id="'+ids.icon+'"]').locator('img.visual-custom-icon').count(),1,'separate Publish exposes the custom SVG inside the labelled icon node');
 assert.equal(await viewer.locator('span.visual-icon[data-node-id="'+ids.icon+'"]').locator('img.visual-custom-icon').getAttribute('src'),`/media/${customIconAssetId}`);
 const publicBadge=viewer.locator('span.visual-badge[data-node-id="'+ids.badge+'"]'),publicIcon=viewer.locator('span.visual-icon[data-node-id="'+ids.icon+'"]');
 assert.equal(await publicBadge.textContent(),finalBadge);assert.equal(await publicBadge.locator('img,script').count(),0);
 assert.equal(await publicIcon.locator('.visual-custom-icon').getAttribute('onload'),null);assert.equal(await publicIcon.locator('.visual-custom-icon').getAttribute('alt'),'');assert.equal(await publicIcon.locator('.visual-custom-icon').getAttribute('aria-hidden'),'true');
 assert.equal(await quote.locator('p').textContent(),finalQuote,'multiline quote is preserved through Save/reload/Publish');
  const mediaImage=viewer.locator('.visual-editor-node[data-node-id="'+ids.image+'"]');
 assert.equal(await mediaImage.getAttribute('alt'),'Kezdőlap borítókép');
 assert.equal(await viewer.locator('video[data-node-id="'+ids.video+'"][controls]').count(),1);
 assert.equal(await viewer.locator('audio[data-node-id="'+ids.audio+'"][controls]').count(),1);
 assert.equal(await viewer.locator('h1[data-node-id="'+ids.heading+'"]').getAttribute('id'),'main-heading');
 const newTabLink=viewer.locator('a[data-node-id="'+ids.link+'"]');
 assert.equal(await newTabLink.getAttribute('target'),'_blank');
 assert.equal(await newTabLink.getAttribute('rel'),'noopener noreferrer');
 await newTabLink.hover();
 assert.equal(await newTabLink.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 52, 86)');
 const tabs=viewer.locator('.visual-editor-node[data-node-id="'+ids.tabs+'"]');
 await tabs.locator('[role=tab]').first().waitFor();
 assert.equal(await tabs.locator('[role=tab]').first().textContent(),expectedModels.tabs.items[0].label);
 assert.equal(await tabs.locator('[role=tabpanel]:visible').count(),1);
 await tabs.locator('[role=tab]').first().focus();
 await viewer.keyboard.press('ArrowRight');
 assert.equal(await tabs.locator('[role=tab]').nth(1).getAttribute('aria-selected'),'true');
 assert.equal(await tabs.locator('[role=tabpanel]:visible').count(),1);
 assert.equal(await tabs.locator('[role=tabpanel]:visible').getAttribute('tabindex'),'0');
 await viewer.keyboard.press('Tab');
 assert.equal(await tabs.locator('[role=tabpanel]:visible').evaluate(el=>document.activeElement===el),true,
  'selected text-only tabpanel receives keyboard focus');
 const isolatedTabs=viewer.locator('.visual-editor-node[data-node-id="'+ids.secondaryTabs+'"]');
 await isolatedTabs.getByRole('tab').first().focus();
 await viewer.keyboard.press('ArrowRight');
 assert.equal(await isolatedTabs.getByRole('tab').nth(1).getAttribute('aria-selected'),'true');
 assert.equal(await isolatedTabs.locator('[role="tabpanel"]').nth(1).textContent(),'Külön csoport második tartalma');
 assert.equal(await isolatedTabs.getByRole('tab').nth(1).evaluate(el=>document.activeElement===el),true);
 assert.equal(await tabs.getByRole('tab').nth(1).getAttribute('aria-selected'),'true',
  'navigating a second published tab widget does not change the first widget selection');
 assert.equal(await tabs.locator('[role="tabpanel"]').nth(1).textContent(),expectedModels.tabs.items[1].content,
  'the first widget keeps its own selected panel content');
 const primaryControls=await tabs.getByRole('tab').nth(1).getAttribute('aria-controls');
 const isolatedControls=await isolatedTabs.getByRole('tab').nth(1).getAttribute('aria-controls');
 assert.notEqual(primaryControls,isolatedControls,'independent published widgets expose distinct panel references');
 assert.equal(await tabs.locator('#'+primaryControls).getAttribute('aria-labelledby'),await tabs.getByRole('tab').nth(1).getAttribute('id'));
 assert.equal(await isolatedTabs.locator('#'+isolatedControls).getAttribute('aria-labelledby'),await isolatedTabs.getByRole('tab').nth(1).getAttribute('id'));
 await isolatedTabs.getByRole('tab').first().click();
 assert.equal(await isolatedTabs.getByRole('tab').first().getAttribute('aria-selected'),'true',
  'pointer selection activates only the clicked widget tab');
 assert.equal(await isolatedTabs.locator('[role="tabpanel"]').first().textContent(),'Külön csoport első tartalma');
 assert.equal(await isolatedTabs.getByRole('tab').first().evaluate(el=>document.activeElement===el),true,
  'pointer selection leaves focus on its selected tab');
 const singleTablist=viewer.locator('.visual-editor-node[data-node-id="'+ids.singleTabs+'"]');
 const singleTab=singleTablist.getByRole('tab');
 assert.equal(await singleTab.count(),1,'the authored one-item tab collection remains a valid tablist');
 await singleTab.focus();
 const beforeSingleTabNavigation=await viewer.evaluate(()=>({href:location.href,historyLength:history.length}));
 for(const key of ['ArrowLeft','ArrowRight','Home','End']){
  await viewer.keyboard.press(key);
  assert.equal(await singleTab.getAttribute('aria-selected'),'true',`${key} keeps the only tab selected`);
  assert.equal(await singleTab.evaluate(el=>document.activeElement===el),true,`${key} keeps focus on the only tab`);
 }
 assert.deepEqual(await viewer.evaluate(()=>({href:location.href,historyLength:history.length})),beforeSingleTabNavigation,
  'no-op navigation in a one-tab list does not add redundant URL state or browser history');
 assert.equal(await tabs.getByRole('tab').nth(1).getAttribute('aria-selected'),'true',
  'pointer navigation in the second widget does not change the first widget');
 await tabs.getByRole('tab').first().click();
 assert.equal(await tabs.getByRole('tab').first().getAttribute('aria-selected'),'true');
 assert.equal(await tabs.locator('[role="tabpanel"]').first().textContent(),expectedModels.tabs.items[0].content);
 assert.equal(await isolatedTabs.getByRole('tab').first().getAttribute('aria-selected'),'true',
  'pointer navigation in the first widget does not change the second widget');
 await tabs.getByRole('tab').nth(1).focus();
 await viewer.keyboard.press('ArrowRight');
 assert.equal(await tabs.getByRole('tab').first().getAttribute('aria-selected'),'true');
 assert.equal(await isolatedTabs.getByRole('tab').first().getAttribute('aria-selected'),'true',
  'changing the first published tab widget leaves the second widget selection isolated');
 const accordion=viewer.locator('.visual-editor-node[data-node-id="'+ids.accordion+'"]');
 assert.equal(await accordion.locator('details').count(),2);
 assert.equal(await accordion.locator('details[open]').count(),1,'Publish applies the saved first-open state');
 const accordionNames=await accordion.locator('details').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('name')));
 assert.ok(accordionNames.every(Boolean)&&accordionNames[0]===accordionNames[1],'Publish applies one node-scoped exclusive disclosure group');
 await accordion.locator('summary').nth(1).click();
 assert.equal(await accordion.locator('details[open]').count(),1,'the published structured Accordion enforces single-open interaction');
 assert.ok(await accordion.locator('details').nth(1).evaluate(el=>el.open));
 const gallery=viewer.locator('.visual-editor-node[data-node-id="'+ids.gallery+'"]');
 await gallery.locator('.visual-gallery-thumb').first().click();
 assert.ok(await gallery.locator('dialog').evaluate(el=>el.open));
 await gallery.locator('.visual-gallery-next').click();
 assert.equal(await gallery.locator('dialog img').getAttribute('alt'),'Második kép');
 await viewer.keyboard.press('ArrowLeft');
 assert.equal(await gallery.locator('dialog img').getAttribute('alt'),expectedModels.gallery.items[0].alt);
 await viewer.keyboard.press('Escape');
 assert.ok(!(await gallery.locator('dialog').evaluate(el=>el.open)));
 const singleGalleryMarkup=renderElementContent('gallery',{version:1,items:[{src:'/media/only.jpg',alt:'Egyetlen kép',caption:'Egyetlen képaláírás'}]},'single-gallery-public-probe');
 await viewer.evaluate(markup=>{const wrapper=document.createElement('div');wrapper.id='single-gallery-public-probe';wrapper.innerHTML=markup;document.body.append(wrapper)},singleGalleryMarkup);
 await viewer.evaluate(async()=>{
  const {activateStructuredContent}=await import('/editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2');
  activateStructuredContent(document.querySelector('#single-gallery-public-probe'));
 });
 const singleGallery=viewer.locator('#single-gallery-public-probe'),singleThumb=singleGallery.locator('.visual-gallery-thumb');
 await singleThumb.click();
 const singleDialog=singleGallery.locator('dialog');
 assert.ok(await singleDialog.evaluate(el=>el.open));
 assert.equal(await singleDialog.locator('img').getAttribute('alt'),'Egyetlen kép');
 assert.equal(await singleDialog.locator('p').textContent(),'Egyetlen képaláírás');
 for(const key of ['ArrowLeft','ArrowRight']){
  const prevented=await singleDialog.evaluate((dialog,key)=>{
   const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});dialog.dispatchEvent(event);return event.defaultPrevented;
  },key);
  assert.equal(prevented,false,`${key} remains available when a gallery contains one image`);
  await viewer.keyboard.press(key);
  assert.equal(await singleDialog.locator('img').getAttribute('alt'),'Egyetlen kép');
  assert.equal(await singleDialog.locator('p').textContent(),'Egyetlen képaláírás');
 }
 await viewer.keyboard.press('Escape');
 assert.ok(!(await singleDialog.evaluate(el=>el.open)),'the single-image dialog still closes with Escape');
 assert.equal(await singleThumb.evaluate(el=>document.activeElement===el),true,'closing the dialog restores focus to its thumbnail');
 const carousel=viewer.locator('.visual-editor-node[data-node-id="'+ids.carousel+'"]');
 assert.equal(await carousel.locator('.visual-carousel-slide:visible').count(),1);
 const structuredCarouselId=await carousel.locator('[data-structured-carousel]').getAttribute('id');
 assert.ok(structuredCarouselId,'the published carousel has a stable region ID');
 assert.equal(await carousel.locator('.visual-carousel-prev').getAttribute('aria-controls'),structuredCarouselId,
  'the previous control is programmatically associated with the carousel region');
 assert.equal(await carousel.locator('.visual-carousel-next').getAttribute('aria-controls'),structuredCarouselId,
  'the next control is programmatically associated with the carousel region');
 await carousel.locator('.visual-carousel-next').click();
 assert.equal(await carousel.locator('.visual-carousel-count').textContent(),'2 / 2');
 assert.equal(await carousel.locator('.visual-carousel-slide:visible h3').textContent(),'Második dia');
 const singleSlideMarkup=renderElementContent('carousel',{version:1,items:[{label:'Egy dia',content:'Egyetlen tartalom',src:'',alt:''}]},'one-slide-public-probe');
 await viewer.evaluate(markup=>{const wrapper=document.createElement('div');wrapper.id='one-slide-public-probe';wrapper.innerHTML=markup;document.body.append(wrapper)},singleSlideMarkup);
 await viewer.evaluate(async()=>{
  const {activateStructuredContent}=await import('/editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2');
  activateStructuredContent(document.querySelector('#one-slide-public-probe'));
 });
 const singleSlide=viewer.locator('#one-slide-public-probe [data-structured-carousel]');
 const singlePrev=singleSlide.getByRole('button',{name:'Előző dia'}),singleNext=singleSlide.getByRole('button',{name:'Következő dia'});
 assert.equal(await singlePrev.isDisabled(),true,'the public previous control is disabled with one slide');
 assert.equal(await singleNext.isDisabled(),true,'the public next control is disabled with one slide');
 await singleNext.focus();
 assert.notEqual(await singleNext.evaluate(el=>document.activeElement===el),true,'a disabled no-op control is not a keyboard focus stop');
 for(const key of ['ArrowLeft','ArrowRight']){
  const prevented=await singleSlide.evaluate((host,key)=>{
   const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});host.dispatchEvent(event);return event.defaultPrevented;
  },key);
  assert.equal(prevented,false,`${key} remains available to the surrounding page when only one slide exists`);
 }
 assert.equal(await singleSlide.locator('.visual-carousel-count').textContent(),'1 / 1');
 assert.equal(await singleSlide.locator('.visual-carousel-slide:visible h3').textContent(),'Egy dia');
  assert.equal(await viewer.locator('.visual-editor-node[data-node-id="'+ids.list+'"]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(17, 34, 51)');
  const list=viewer.locator('.visual-editor-node[data-node-id="'+ids.list+'"]');
 assert.equal(await list.locator('li').count(),3);
 const table=viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"]');
 assert.equal(await table.locator('th').count(),3,'separate Publish exposes the explicitly saved third header');
 assert.deepEqual(await table.locator('thead th').allTextContents(),[expectedModels.table.rows[0][0],expectedModels.table.rows[0][1],'Platform']);
 assert.equal(await table.locator('tbody tr').count(),2,'published table includes inserted and reordered data');
 assert.deepEqual(await table.locator('tbody tr').last().locator('td').allTextContents(),
  ['További játék','77','Konzol'],'row order and all cells survive Save, reload and separate Publish');
 await select(ids.table);
 await keyboard(tableInspector.getByRole('button',{name:'− Utolsó oszlop',exact:true}));
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.structured-input').length)),[2,2,2],
  'removing the final column keeps every earlier column in place');
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.flatMap(row=>Array.from(row.querySelectorAll('.structured-input input,.structured-input textarea'),input=>input.value))),
  [expectedModels.table.rows[0][0],expectedModels.table.rows[0][1],expectedModels.table.rows[1][0],expectedModels.table.rows[1][1],
   expectedModels.table.rows[2][0],expectedModels.table.rows[2][1]],'removing the final column preserves all retained cells');
 await editor.locator('#save').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false,'removing a column persists through Save without implicit Publish');
 assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.contentModel.rows,expectedModels.table.rows.map(row=>row.slice(0,2)));
 assert.deepEqual(published.pages[pageId].nodes[ids.table].props.contentModel.rows,expectedModels.table.rows,
  'the public snapshot keeps the published third column until the separate Publish action');
 await viewer.goto(base+'/p/test');
 // The public page shell loads before its async authored table hydration.
 // Wait for the first actual header, then keep the exact pre-Publish count.
 await viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] thead th').first().waitFor({state:'attached'});
 assert.equal(await viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] th').count(),3,
  'Save of the column removal does not alter the live public table');
 await editor.reload();
 await select(ids.table);
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.structured-input').length)),[2,2,2],
  'the removed column stays removed after Save and a fresh Editor load');
 await editor.locator('#publish').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true,'column removal reaches the public snapshot only on explicit Publish');
 await viewer.goto(base+'/p/test');
 const finalTable=viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"]');
 await finalTable.locator('thead th').first().waitFor({state:'attached'});
 assert.deepEqual(await finalTable.locator('thead th').allTextContents(),expectedModels.table.rows[0].slice(0,2));
 assert.deepEqual(await finalTable.locator('tbody tr').last().locator('td').allTextContents(),['További játék','77'],
  'the separately published removal preserves earlier headers, row order, and values');
 await editor.screenshot({path:'/tmp/creator-ux-p0-structured-desktop.png'});
 await viewer.screenshot({path:'/tmp/creator-ux-p0-public-content.png'});
 await editor.setViewportSize({width:390,height:800});
 await editor.locator('.node[data-node-id="'+ids.tabs+'"]').evaluate(el=>el.click());
 const mobile=editor.locator('.structured-item .structured-action').first();
 await mobile.waitFor({state:'attached'});
 assert.ok(await mobile.evaluate(el=>getComputedStyle(el).minHeight==='44px'));
 await editor.screenshot({path:'/tmp/creator-ux-p0-structured-mobile.png'});
 const recovery=await editor.evaluate(async()=>{
  const {renderBasicContentInspector}=await import('/editor-v2/ui/basic-content-inspector.js?v=20261224-d06-icon-media-v1');const results=[];
  for(const type of ['badge','quote','icon'])for(const mode of ['false','throw']){
   const original={text:'Mentett szöveg',attribution:'Mentett szerző',icon:'heart',label:'Mentett leírás',unknown:{keep:'same'}};
   const node={id:'basic-recovery',type,props:structuredClone(original)};let allow=false,accepted,guard;
   const root=renderBasicContentInspector(node,next=>{if(!allow){if(mode==='throw')throw Error('Fixture rejection');return false;}accepted=structuredClone(next);return true;},{pending:fn=>{guard=fn;}});
   document.querySelector('#inspectorBody').append(root);
   const input=type==='icon'?root.querySelector('[aria-label="Ikon leírása"]'):root.querySelector(type==='quote'?'textarea':'input');const before=input.value;
   input.focus();input.value='Elutasított';input.dispatchEvent(new InputEvent('input',{bubbles:true}));
   const rejected=input.hasAttribute('aria-invalid')&&!guard()&&!accepted;
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const escaped=input.value===before&&guard();
   allow=true;input.value='Új szöveg';input.dispatchEvent(new Event('change',{bubbles:true}));
   let fresh=(type==='icon'?accepted.label:accepted.text)==='Új szöveg'&&JSON.stringify(accepted.unknown)===JSON.stringify(original.unknown)&&guard();
   if(type==='quote'){
    const source=root.querySelector('input');source.focus();source.value='Új szerző';source.dispatchEvent(new InputEvent('input',{bubbles:true}));fresh=fresh&&accepted.text==='Új szöveg'&&accepted.attribution==='Új szerző';
   }else if(type==='icon'){
    const picker=root.querySelector('select');picker.value='star';picker.dispatchEvent(new Event('change',{bubbles:true}));fresh=fresh&&accepted.icon==='star'&&accepted.label==='Új szöveg';
   }
   const unchanged=JSON.stringify(node.props)===JSON.stringify(original);root.remove();
   const locked=renderBasicContentInspector({...node,locked:true},()=>{throw Error('Locked basic content changed');});document.querySelector('#inspectorBody').append(locked);
   const lockedSafe=[...locked.querySelectorAll('input,textarea,select')].every(el=>el.disabled);locked.remove();
   results.push({type,mode,rejected,escaped,fresh,unchanged,lockedSafe});
  }return results;
 });
 for(const result of recovery)for(const key of ['rejected','escaped','fresh','unchanged','lockedSafe'])assert.equal(result[key],true,JSON.stringify(result));
 const legacyIconRecovery=await editor.evaluate(async()=>{
  const {renderBasicContentInspector}=await import('/editor-v2/ui/basic-content-inspector.js?v=20261224-d06-icon-media-v1');
  const original={icon:'old-camera-v1',label:'Megőrzendő képleírás'},node={id:'legacy-icon',type:'icon',props:{...original}};
  let calls=0,accepted;
  const panel=renderBasicContentInspector(node,next=>{calls++;accepted=structuredClone(next);return true;});
  const picker=panel.querySelector('select'),notice=panel.querySelector('.property-validation[role="status"]');
  const opened={selected:picker.value,notice:notice?.textContent,noticeHidden:notice?.hidden,calls,original:structuredClone(node.props)};
  picker.value='sparkles';picker.dispatchEvent(new Event('change',{bubbles:true}));
  return {opened,values:[...picker.options].map(option=>option.value),calls,accepted,noticeHidden:notice.hidden,original:node.props};
 });
 assert.deepEqual(legacyIconRecovery.opened,{selected:'old-camera-v1',notice:'A korábban mentett ikonazonosító nem támogatott. Válassz egy elérhető ikont a javításhoz; a megnyitás nem módosítja a piszkozatot.',noticeHidden:false,calls:0,original:{icon:'old-camera-v1',label:'Megőrzendő képleírás'}});
 assert.deepEqual(legacyIconRecovery.values,['old-camera-v1',...ICON_CHOICES.map(({id})=>id)]);
 assert.equal(legacyIconRecovery.calls,1,'an explicit supported replacement is the only recovery write');
 assert.deepEqual(legacyIconRecovery.accepted,{icon:'sparkles',label:'Megőrzendő képleírás',iconAssetId:''},'unsupported icon repair preserves the accessible label and clears any stale custom SVG reference');
 assert.equal(legacyIconRecovery.noticeHidden,true,'the recovery warning clears only after a valid choice');
 assert.deepEqual(legacyIconRecovery.original,{icon:'old-camera-v1',label:'Megőrzendő képleírás'},'opening the Inspector never mutates the legacy Page Model');
 const structuredRecovery=await editor.evaluate(async()=>{
  const {renderStructuredInspector}=await import('/editor-v2/ui/structured-inspector.js?v=20261203-editor-components-responsive-v2');
  const {createElementContent}=await import('/editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2');const results=[];
  for(const type of ['list','table','tabs','accordion','gallery','carousel'])for(const mode of ['false','throw']){
   const node={id:'structured-recovery',type,props:{contentModel:createElementContent(type),unknown:{keep:'same'}}};
   const before=JSON.stringify(node.props);let allow=false,accepted,guard;
   const root=renderStructuredInspector(node,next=>{if(!allow){if(mode==='throw')throw Error('Fixture rejection');return false;}accepted=structuredClone(next);return true;},{pending:fn=>{guard=fn;}});
   document.querySelector('#inspectorBody').append(root);
   const fields=root.querySelectorAll('.structured-item .structured-input input,.structured-item .structured-input textarea'),first=fields[0],second=fields[1],original=first.value;
   first.focus();first.value='Elutasított';first.dispatchEvent(new InputEvent('input',{bubbles:true}));
   const rejected=first.hasAttribute('aria-invalid')&&!guard()&&!accepted;
   first.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const escaped=first.value===original&&guard();
   allow=true;const final=type==='gallery'?'/media/new.svg':'Új első érték';first.value=final;first.dispatchEvent(new Event('change',{bubbles:true}));
   let fresh=true;
   if(second){
    second.focus();second.value='Új második érték';second.dispatchEvent(new InputEvent('input',{bubbles:true}));
    const saved=type==='table'?accepted.rows[0][0]:type==='list'?accepted.items[0]:type==='gallery'?accepted.items[0].src:accepted.items[0].label;
    fresh=saved===final&&guard();
   }
   const unchanged=JSON.stringify(node.props)===before;root.remove();
   const locked=renderStructuredInspector({...node,locked:true},()=>{throw Error('Locked structured content changed');});document.querySelector('#inspectorBody').append(locked);
   const lockedSafe=[...locked.querySelectorAll('input,textarea,button')].every(el=>el.disabled);locked.remove();
   results.push({type,mode,rejected,escaped,fresh,unchanged,lockedSafe});
  }return results;
 });
 for(const result of structuredRecovery)for(const key of ['rejected','escaped','fresh','unchanged','lockedSafe'])assert.equal(result[key],true,JSON.stringify(result));
 const invalidStructuredRecovery=await editor.evaluate(async()=>{
  const {renderStructuredInspector}=await import('/editor-v2/ui/structured-inspector.js?v=20261203-editor-components-responsive-v2');
  const node={id:'invalid-structured-table',type:'table',props:{contentModel:{version:1,rows:[['Fejléc','Megmaradó adat'],['Rövid sor']]}}};
  const original=structuredClone(node.props);let recovered=null;
  const panel=renderStructuredInspector(node,next=>{recovered=structuredClone(next);return true;});
  document.querySelector('#inspectorBody').append(panel);
  const warning=panel.querySelector('[role="alert"]');
  const editControls=panel.querySelectorAll('.structured-input input,.structured-input textarea,[data-structured-action]:not([data-structured-action="reset-invalid"])');
  const reset=panel.querySelector('[data-structured-action="reset-invalid"]');
  const readOnly=Boolean(warning)&&editControls.length===0&&JSON.stringify(node.props)===JSON.stringify(original);
  reset?.click();
  const result={readOnly,warning:warning?.textContent||'',resetAvailable:Boolean(reset),recovered,recoveredOnlyAfterExplicitAction:Boolean(recovered)};
  panel.remove();return result;
 });
 assert.equal(invalidStructuredRecovery.readOnly,true,'malformed saved rows must not appear editable as default content or be overwritten by a later field edit');
 assert.match(invalidStructuredRecovery.warning,/hibás|sérült|formátum/i);
 assert.equal(invalidStructuredRecovery.resetAvailable,true,'a destructive recovery remains explicit and user controlled');
 assert.equal(invalidStructuredRecovery.recoveredOnlyAfterExplicitAction,true);
 assert.deepEqual(invalidStructuredRecovery.recovered,{version:1,rows:[['Oszlop 1','Oszlop 2'],['Adat 1','Adat 2']]});
 const focusGuards=await editor.evaluate(async()=>{
  const {renderStructuredInspector}=await import('/editor-v2/ui/structured-inspector.js?v=20261203-editor-components-responsive-v2');
  const {createElementContent}=await import('/editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2');
  const host=document.createElement('div');document.querySelector('#inspectorBody').append(host);
  const outside=document.createElement('button');outside.textContent='Másik vezérlő';document.body.append(outside);
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const make=(id,model=createElementContent('list'),type='list',locked=false)=>({id,type,locked,props:{contentModel:model}});
  const button=kind=>host.querySelector(`[data-structured-action="${kind}"]`);
  const mount=(node,apply)=>{host.replaceChildren(renderStructuredInspector(node,apply));};
  const checks={};let calls=0;
  mount(make('rejected-focus'),()=>{calls++;return false;});button('add').focus();const rejected=button('add');rejected.click();await frame();
  checks.rejected=calls===1&&document.activeElement===rejected&&host.querySelectorAll('.structured-item').length===3;
  const initial=make('focus-fixture');
  const apply=next=>{mount(make(initial.id,next),apply);return true;};
  mount(initial,apply);button('add').focus();button('add').click();outside.focus();await frame();checks.newerFocus=document.activeElement===outside;
  mount(initial,apply);button('add').focus();button('add').click();mount(make('different-node'),()=>true);await frame();checks.differentNode=document.activeElement===document.body;
  mount(initial,apply);button('add').focus();button('add').click();mount(initial,apply);await frame();checks.sameNodeNewRender=document.activeElement===document.body;
  const dock=document.querySelector('#rightDock'),wasClosed=dock.classList.contains('closed');
  mount(initial,apply);button('add').focus();button('add').click();dock.classList.add('closed');await frame();checks.closedPanel=document.activeElement===document.body;dock.classList.toggle('closed',wasClosed);
  mount(initial,apply);outside.focus();button('add').click();await frame();checks.programmatic=document.activeElement===outside;
  mount(initial,apply);button('add').focus();button('add').click();button('add').focus();button('add').click();await frame();
  const last=host.querySelector('.structured-item:last-of-type .structured-input textarea');checks.newestAction=host.querySelectorAll('.structured-item').length===5&&document.activeElement===last;
  calls=0;
  for(const node of [make('locked-focus',undefined,'list',true),make('minimum-list',{version:1,ordered:false,items:['One']}),make('maximum-list',{version:1,ordered:false,items:Array(40).fill('One')}),make('minimum-table',{version:1,rows:[['Header']]},'table'),make('maximum-table',{version:1,rows:[Array(12).fill('Header')]},'table')]){
   mount(node,()=>{calls++;return true;});for(const disabled of host.querySelectorAll('button:disabled'))disabled.click();
  }
  checks.disabled=calls===0;
  const capRows={version:1,rows:Array.from({length:40},(_,i)=>[i===0?'Fejléc':'Sor '+i])};
  mount(make('max-table-rows',capRows,'table'),()=>{calls++;return true;});
  checks.tableRowLimit=button('add-row')?.disabled===true&&
    [...host.querySelectorAll('[data-structured-action="insert-row"]')].length===40&&
    [...host.querySelectorAll('[data-structured-action="insert-row"]')].every(el=>el.disabled);
  host.remove();outside.remove();return checks;
 });
 assert.deepEqual(focusGuards,{rejected:true,newerFocus:true,differentNode:true,sameNodeNewRender:true,closedPanel:true,programmatic:true,newestAction:true,disabled:true,tableRowLimit:true});
 // Simulate an older persisted document with a row shape that the tolerant
 // legacy renderer can display but the Inspector must not silently coerce.
 // Exercise the real draft endpoint and keep Save distinct from Publish.
 draft.pages[pageId].nodes[ids.legacyList].props.contentModel.items[1]=null;
 await editor.reload();
 const postsBeforeInspection=posts.length;
 for(const width of [1366,390]){
  await editor.setViewportSize({width,height:900});await select(ids.legacyList);
  const inspector=editor.locator('.structured-inspector'),warning=inspector.getByRole('alert');
  await warning.waitFor();
  assert.match(await warning.textContent(),/2\. sora/);
  assert.equal(await inspector.locator('.structured-input').count(),0,'malformed legacy rows do not expose lossy normal inputs at '+width+'px');
  const repair=inspector.getByRole('button',{name:'Hibás sorok cseréje alapértékre'});
  assert.equal(await repair.isEnabled(),true);
  assert.equal(posts.length,postsBeforeInspection,'opening recovery never writes or publishes at '+width+'px');
  assert.deepEqual(draft.pages[pageId].nodes[ids.legacyList].props.contentModel.items,
   ['Megőrzendő első sor',null,'Megőrzendő harmadik sor'],'the malformed row remains persisted until explicit repair');
 }
 await select(ids.badge);
 await editor.locator('.basic-content-inspector').getByRole('textbox',{name:'Címke szövege',exact:true}).fill('Nem kapcsolódó mentett módosítás');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false,'an unrelated Save remains draft-only');
 assert.deepEqual(draft.pages[pageId].nodes[ids.legacyList].props.contentModel.items,
  ['Megőrzendő első sor',null,'Megőrzendő harmadik sor'],'saving another node must preserve the untouched malformed row exactly');
 await editor.reload();await select(ids.legacyList);
 await editor.locator('.structured-inspector').getByRole('alert').waitFor();
 const postsBeforeRepair=posts.length;
 await editor.locator('.structured-inspector').getByRole('button',{name:'Hibás sorok cseréje alapértékre'}).click();
 assert.equal(await editor.locator('.structured-inspector .structured-item textarea').nth(1).inputValue(),'');
 assert.equal(posts.length,postsBeforeRepair,'explicit recovery is still a local draft edit');
 await editor.keyboard.press('Control+z');
 await editor.locator('.structured-inspector').getByRole('alert').waitFor();
 assert.equal(posts.length,postsBeforeRepair,'Undo restores the malformed draft without persisting it');
 await editor.keyboard.press('Control+Shift+z');
 assert.equal(await editor.locator('.structured-inspector .structured-item textarea').nth(1).inputValue(),'','Redo restores only the explicit repair');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false,'recovered legacy content is saved as a draft first');
 assert.deepEqual(draft.pages[pageId].nodes[ids.legacyList].props.contentModel.items,
  ['Megőrzendő első sor','','Megőrzendő harmadik sor'],'only the malformed row is replaced');
 await editor.reload();await select(ids.legacyList);
 assert.deepEqual(await editor.locator('.structured-inspector .structured-item textarea').evaluateAll(fields=>fields.map(field=>field.value)),
  ['Megőrzendő első sor','','Megőrzendő harmadik sor'],'explicit recovery survives draft reload');
 await viewer.reload();
 const publicLegacy=viewer.locator('.visual-editor-node[data-node-id="'+ids.legacyList+'"]');
 assert.deepEqual(await publicLegacy.locator('li').allTextContents(),
  ['Megőrzendő első sor','Sérült sor helyőrzője','Megőrzendő harmadik sor'],'Save alone leaves the previous published list intact');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true,'Publish is the separate publication operation');
 await viewer.reload();
 assert.deepEqual(await viewer.locator('.visual-editor-node[data-node-id="'+ids.legacyList+'"]').locator('li').allTextContents(),
  ['Megőrzendő első sor','','Megőrzendő harmadik sor'],'the repaired model appears publicly only after Publish');
 // A malformed structured table needs the same end-to-end recovery guarantees
 // as the legacy list: opening and unrelated edits cannot coerce stored rows.
 const malformedTable={version:1,rows:[['Fejléc','Megmaradó adat'],[{legacy:{value:'nem szöveg cella'}},'Második sor']]};
 const previousPublishedTable=structuredClone(published.pages[pageId].nodes[ids.table].props.contentModel);
 draft.pages[pageId].nodes[ids.table].props.contentModel=structuredClone(malformedTable);
 await editor.reload();
 const postsBeforeTableInspection=posts.length;
 for(const width of [1366,390]){
  await editor.setViewportSize({width,height:900});await select(ids.table);
  const inspector=editor.locator('.structured-inspector'),warning=inspector.getByRole('alert');
  await warning.waitFor();
  assert.match(await warning.textContent(),/hibás|nem támogatott.*formátum/i,
   'the malformed table warns instead of silently normalizing at '+width+'px');
  assert.equal(await inspector.locator('.structured-input').count(),0,
   'object-valued table cells stay read-only until an explicit repair at '+width+'px');
  assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.contentModel,malformedTable,
   'opening the table Inspector preserves the exact persisted object-valued cells at '+width+'px');
  assert.equal(posts.length,postsBeforeTableInspection,
   'opening table recovery never Saves or Publishes at '+width+'px');
 }
 await select(ids.badge);
 await editor.locator('.basic-content-inspector').getByRole('textbox',{name:'Címke szövege',exact:true}).fill('Táblázat-helyreállítási izolációs mentés');
 const postsBeforeTableUnrelatedSave=posts.length;
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,postsBeforeTableUnrelatedSave+1);
 assert.equal(posts.at(-1).publish,false,'an unrelated Save remains draft-only during table recovery');
 assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.contentModel,malformedTable,
  'saving another element preserves the malformed table exactly');
 assert.deepEqual(published.pages[pageId].nodes[ids.table].props.contentModel,previousPublishedTable,
  'an unrelated Save leaves the previously published table untouched');
 await editor.reload();await select(ids.table);
 const recoveryTableInspector=editor.locator('.structured-inspector');
 await recoveryTableInspector.getByRole('alert').waitFor();
 const postsBeforeTableRepair=posts.length;
 const repairTableButton=recoveryTableInspector.getByRole('button',{name:'Hibás sorok cseréje alapértékre'});
 await repairTableButton.focus();
 await editor.keyboard.press('Enter');
 await editor.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
 assert.equal(await editor.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Oszlop 1',
  'keyboard recovery moves focus to the first repaired table cell instead of losing the active Inspector position');
 const repairedTable={version:1,rows:[['Fejléc','Megmaradó adat'],['Oszlop 1','Oszlop 2']]};
 const editorTable=editor.locator('.node[data-node-id="'+ids.table+'"]');
 assert.equal(await editorTable.locator('thead th[scope="col"]').count(),2,
  'explicit recovery restores a valid two-column header on the Canvas');
 assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.contentModel,malformedTable,
  'explicit recovery remains local until Save');
 assert.equal(posts.length,postsBeforeTableRepair,'repair never autosaves or publishes the table');
 await editor.keyboard.press('Control+z');await recoveryTableInspector.getByRole('alert').waitFor();
 assert.deepEqual(draft.pages[pageId].nodes[ids.table].props.contentModel,malformedTable,
  'Undo restores the malformed local table without changing the server draft');
 assert.equal(posts.length,postsBeforeTableRepair,'Undo and recovery remain local');
 await editor.keyboard.press('Control+Shift+z');
 assert.equal(await editorTable.locator('thead th[scope="col"]').count(),2,
  'Redo restores the explicit table repair');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false,'the repaired table is first persisted by Save');
 assert.deepEqual(posts.at(-1).document.pages[pageId].nodes[ids.table].props.contentModel,repairedTable,
  'Save stores only the explicit malformed-row replacement and preserves valid table rows');
 assert.deepEqual(published.pages[pageId].nodes[ids.table].props.contentModel,previousPublishedTable,
  'draft Save keeps the previous public table snapshot intact');
 await editor.reload();await select(ids.table);
 assert.deepEqual(await editor.locator('.structured-item').evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('.structured-input input,.structured-input textarea'),field=>field.value))),
  repairedTable.rows,'table recovery survives a full Editor reload');
 await viewer.reload();
 const unchangedPublicTable=viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] .visual-structured-table');
 assert.deepEqual(await unchangedPublicTable.locator('thead th').allTextContents(),previousPublishedTable.rows[0],
  'draft Save keeps the original public table headings');
 assert.deepEqual(await unchangedPublicTable.locator('tbody tr').evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('td'),cell=>cell.textContent))),
  previousPublishedTable.rows.slice(1),'draft Save keeps every previous public table data row');
 const postsBeforeTablePublish=posts.length;
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
 assert.equal(posts.length,postsBeforeTablePublish+1);
 assert.equal(posts.at(-1).publish,true,'only explicit Publish exposes the recovered table');
 await viewer.reload();
 const publicRepairedTable=viewer.locator('.visual-editor-node[data-node-id="'+ids.table+'"] .visual-structured-table');
 assert.deepEqual(await publicRepairedTable.locator('thead th[scope="col"]').allTextContents(),repairedTable.rows[0],
  'separate Publish exposes exactly the recovered accessible headings');
 assert.deepEqual(await publicRepairedTable.locator('tbody tr').evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('td'),cell=>cell.textContent))),
  repairedTable.rows.slice(1),'separate Publish exposes repaired data cells in order');
 const postsBeforeMalformedReset=posts.length,publishedGallery=structuredClone(published.pages[pageId].nodes[ids.gallery].props.contentModel);
 draft.pages[pageId].nodes[ids.gallery].props.contentModel={version:1,items:'invalid'};
 await editor.reload();await select(ids.gallery);
 const resetInspector=editor.locator('.structured-inspector');await resetInspector.getByRole('alert').waitFor();
 const resetButton=resetInspector.getByRole('button',{name:'Alapértelmezett tartalom visszaállítása'});
 await resetButton.focus();await editor.keyboard.press('Enter');
 await editor.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
 assert.equal(await editor.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Kép URL',
  'keyboard reset of a wholly malformed model returns focus to the first default field');
 assert.equal(posts.length,postsBeforeMalformedReset,'malformed-content reset remains a local draft edit');
 assert.deepEqual(published.pages[pageId].nodes[ids.gallery].props.contentModel,publishedGallery,
  'local reset never changes the separately published gallery');
 assert.deepEqual(errors,[]);
});

test('EDT-019 modern and legacy component options survive draft Save and Publish and use isolated accessible interactions',async t=>{
 const state=createEditorState(createDocument()),pageId=state.document.activePageId,root=activePage(state).rootId;
 const ids={};
 const tableRows=[['Név','Pont'],['A','10'],['B','2'],['C','2']];
 const add=(name,type,authored,props,parentId=root)=>{
  execute(state,{type:'element.add',payload:{type,parentId,name,authored,props}});ids[name]=state.selection.primaryId;return ids[name];
 };
 // A container's Page Model ID must not take ownership of its descendant tabs.
 const section=add('section','section',true,{});
 for(const legacy of [false,true]){
  const prefix=legacy?'legacy':'modern';
  add(prefix+'Table','table',!legacy,legacy?{contentModel:{version:1,rows:tableRows}}:{header:true,rows:tableRows});
  add(prefix+'Tabs','tabs',!legacy,legacy?{contentModel:{version:1,items:[{label:'Első',content:'Első tartalom'},{label:'Második',content:'Második tartalom'}]}}:{items:[{title:'Első',text:'Első tartalom'},{title:'Második',text:'Második tartalom'}]},legacy?root:section);
  add(prefix+'Carousel','carousel',!legacy,legacy?{contentModel:{version:1,items:[{label:'Első',content:'Első tartalom',src:'',alt:''},{label:'Második',content:'Második tartalom',src:'',alt:''},{label:'Harmadik',content:'Harmadik tartalom',src:'',alt:''}]}}:{items:[{src:'/first.jpg',alt:'Első'},{src:'/second.jpg',alt:'Második'},{src:'/third.jpg',alt:'Harmadik'}]});
 }
 add('thumbnailCarousel','carousel',true,{ariaLabel:'Képes diaválasztó',items:[
  {src:'/assets/sanci-v3/shop-photo-hoodie-front.webp',alt:'Elölnézet',pickerLabel:'Elöl'},
  {src:'/assets/sanci-v3/shop-photo-hoodie-back.webp',alt:'Hátulnézet',pickerLabel:'Hátul'},
  {src:'/assets/sanci-v3/shop-photo-hoodie-mark.webp',alt:'Logó részlete',pickerLabel:'Logó'}
 ]});
 let draft=structuredClone(state.document),published=structuredClone(state.document),version=1;
 const posts=[],rootDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(rootDir,'.'+path);
  if(!file.startsWith(rootDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{server.closeAllConnections();await browser?.close();await new Promise(done=>server.close(done));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 await live.emulateMedia({reducedMotion:'reduce'});
 const errors=[];editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('live: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const select=async name=>{
  await editor.locator(`.node[data-node-id="${ids[name]}"]`).evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 };
 const modernField=key=>editor.locator(`.content-schema-field[data-content-key="${key}"]`);
 const legacyField=key=>editor.locator(`.structured-inspector [data-inspector-key="props.contentModel.${key}"]`);
 for(const profile of ['modern','legacy']){
  const field=profile==='modern'?modernField:legacyField;
  await select(profile+'Table');
  await field('rowHeader').locator('input').check();await field('sortable').locator('input').check();await field('caption').locator('input').fill(profile+' adat');
  await select(profile+'Tabs');await field('tabActivation').locator('select').selectOption('manual');
  await select(profile+'Carousel');await field('slidePicker').locator('input').check();
  const wrap=field('wrapNavigation').locator('input');if(profile==='modern')await wrap.check();else await wrap.uncheck();
  await field('autoRotate').locator('input').check();await field('rotationSeconds').locator('select').selectOption('5');
  const canvasRotation=editor.locator(`.node[data-node-id="${ids[profile+'Carousel']}"] [data-carousel-rotation]`);await canvasRotation.waitFor();
  assert.match(await canvasRotation.textContent(),/indítása|csökkentett mozgás/,'authoring does not implicitly start motion');
 }
 await select('thumbnailCarousel');
 await modernField('slidePicker').locator('input').check();
 await modernField('pickerStyle').locator('select').selectOption('thumbnails');
 const editorThumbnail=editor.locator(`.node[data-node-id="${ids.thumbnailCarousel}"] [data-carousel-picker-style="thumbnails"]`);
 await editorThumbnail.waitFor();
 assert.equal(await editorThumbnail.getByRole('button',{name:'Hátul',exact:true}).locator('img').getAttribute('alt'),'');
 await editorThumbnail.getByRole('button',{name:'Hátul',exact:true}).press('Enter');
 await editorThumbnail.locator('[data-carousel-pill-index="1"][aria-current="true"]').waitFor();
 assert.equal(await editor.locator('dialog.creator-lightbox[open]').count(),0,'canvas thumbnail selection does not open the lightbox');
 assert.equal(posts.length,0,'component configuration edits never save or publish automatically');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);
 const saved=(profile,name)=>{const props=draft.pages[pageId].nodes[ids[profile+name]].props;return profile==='legacy'?props.contentModel:props};
 for(const profile of ['modern','legacy']){
  assert.equal(saved(profile,'Table').rowHeader,true);assert.equal(saved(profile,'Table').sortable,true);assert.equal(saved(profile,'Table').caption,profile+' adat');
  assert.equal(saved(profile,'Tabs').tabActivation,'manual');assert.equal(saved(profile,'Carousel').slidePicker,true);assert.equal(saved(profile,'Carousel').wrapNavigation,profile==='modern');
 }
 for(const profile of ['modern','legacy']){assert.equal(saved(profile,'Carousel').autoRotate,true);assert.equal(saved(profile,'Carousel').rotationSeconds,'5');}
 assert.equal(draft.pages[pageId].nodes[ids.thumbnailCarousel].props.pickerStyle,'thumbnails');
 assert.equal(draft.pages[pageId].nodes[ids.thumbnailCarousel].props.slidePicker,true);
 await live.goto(base+'/p/test');await live.locator('[data-node-id="'+ids.modernTable+'"]').waitFor();
 assert.equal(await live.locator('[data-carousel-picker-style="thumbnails"]').count(),0,'draft Save does not expose a public thumbnail picker');
 assert.equal(await live.locator('[data-carousel-rotation]').count(),0,'draft Save does not enable public rotation');
 assert.equal(await live.locator('[data-content-sort-column]').count(),0,'draft Save leaves public table interactivity unchanged');
 assert.equal(await live.locator('[data-tab-activation="manual"]').count(),0,'draft Save leaves public tab mode unchanged');
 await editor.reload();await select('modernTabs');assert.equal(await modernField('tabActivation').locator('select').inputValue(),'manual','reopening the draft shows the persisted options');
 await select('modernCarousel');assert.equal(await modernField('autoRotate').locator('input').isChecked(),true);assert.equal(await modernField('rotationSeconds').locator('select').inputValue(),'5');
 await select('legacyCarousel');assert.equal(await legacyField('autoRotate').locator('input').isChecked(),true);assert.equal(await legacyField('rotationSeconds').locator('select').inputValue(),'5');
 await select('thumbnailCarousel');assert.equal(await modernField('pickerStyle').locator('select').inputValue(),'thumbnails');
 assert.equal(await editorThumbnail.getByRole('button').count(),3,'thumbnail layout persists after draft reload');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);
 await live.reload();
 const liveNode=name=>live.locator(`[data-node-id="${ids[name]}"]`);
 for(const profile of ['modern','legacy']){
  const table=liveNode(profile+'Table').locator('table');await table.waitFor();
  assert.equal(await table.locator('caption').textContent(),profile+' adat');
  const sort=table.getByRole('button',{name:'Rendezés: Pont'}),heading=sort.locator('..');
  const rowNames=()=>table.locator('tbody th[scope="row"]').allTextContents();
  assert.deepEqual(await rowNames(),['A','B','C']);
  await sort.focus();await sort.press('Enter');assert.equal(await heading.getAttribute('aria-sort'),'ascending');assert.deepEqual(await rowNames(),['B','C','A'],'numeric values sort naturally and equal values retain authorial order');
  await sort.press('Space');assert.equal(await heading.getAttribute('aria-sort'),'descending');assert.deepEqual(await rowNames(),['A','B','C']);
  await sort.tap();assert.equal(await heading.getAttribute('aria-sort'),null);assert.deepEqual(await rowNames(),['A','B','C'],'the third activation restores the original authored order');
  const tabs=liveNode(profile+'Tabs').getByRole('tab');const first=tabs.first(),second=tabs.nth(1);
  await first.focus();await first.press('ArrowRight');assert.equal(await second.evaluate(el=>document.activeElement===el),true);
  assert.equal(await first.getAttribute('aria-selected'),'true','manual tabs move focus without changing the selected content');
  assert.equal(await second.getAttribute('tabindex'),'0');
  await second.press('Enter');assert.equal(await second.getAttribute('aria-selected'),'true');
  await second.press('Home');assert.equal(await first.evaluate(el=>document.activeElement===el),true);assert.equal(await second.getAttribute('aria-selected'),'true');
  await first.press('Space');assert.equal(await first.getAttribute('aria-selected'),'true');
  // Native combobox keys stay local; all other navigation updates the same selection.
  const carousel=liveNode(profile+'Carousel'),picker=carousel.getByRole('combobox');await picker.selectOption('2');
  const counter=carousel.locator(profile==='modern'?'[data-carousel-status]':'.visual-carousel-count');
  await live.waitForFunction(({id,selector})=>document.querySelector(`[data-node-id="${id}"] ${selector}`)?.textContent==='3 / 3',{id:ids[profile+'Carousel'],selector:profile==='modern'?'[data-carousel-status]':'.visual-carousel-count'});
  const next=carousel.getByRole('button',{name:profile==='modern'?'Következő kép':'Következő dia'});
  assert.equal(await carousel.locator('[data-carousel-rotation]').isDisabled(),true,'reduced-motion visitors cannot auto-rotate');
  assert.equal(await counter.getAttribute('aria-live'),'polite');
  if(profile==='modern'){
   await next.tap();await live.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [data-carousel-status]`)?.textContent==='1 / 3',ids.modernCarousel);
   assert.equal(await picker.inputValue(),'0','wrapped pointer navigation synchronizes the direct slide picker');
  }else{
   assert.equal(await next.getAttribute('aria-disabled'),'true','a bounded legacy carousel advertises its end');
   assert.equal(await picker.inputValue(),'2');
   await carousel.locator('[data-structured-carousel]').press('Home');assert.equal(await counter.textContent(),'1 / 3');assert.equal(await picker.inputValue(),'0');
  }
 }
 // The public thumbnail picker is a native labelled button group on mobile.
 const thumbnail=liveNode('thumbnailCarousel'),group=thumbnail.getByRole('group',{name:'Képes diaválasztó – kép kiválasztása',exact:true});
 const thumbButtons=group.getByRole('button'),back=group.getByRole('button',{name:'Hátul',exact:true});
 await group.scrollIntoViewIfNeeded();
 assert.equal(await thumbButtons.count(),3);
 assert.equal(await group.locator('img[alt=""]').count(),3);
 await live.waitForFunction(id=>[...document.querySelectorAll(`[data-node-id="${id}"] [data-carousel-picker-style] img`)].every(image=>image.complete&&image.naturalWidth>0),ids.thumbnailCarousel);
 await back.locator('img').tap();
 await group.locator('[data-carousel-pill-index="1"][aria-current="true"]').waitFor();
 assert.equal(await thumbnail.locator('[data-carousel-status]').textContent(),'2 / 3');
 assert.equal(await live.locator('dialog.creator-lightbox[open]').count(),0,'a nested thumbnail image tap selects the corresponding slide, not the lightbox');
 await back.press('End');
 await group.locator('[data-carousel-pill-index="2"][aria-current="true"]').waitFor();
 assert.equal(await group.getByRole('button',{name:'Logó',exact:true}).evaluate(el=>document.activeElement===el),true);
 assert.equal(await thumbnail.locator('[data-carousel-status]').textContent(),'3 / 3');
 await thumbButtons.nth(2).press('Home');
 await group.locator('[data-carousel-pill-index="0"][aria-current="true"]').waitFor();
 assert.equal(await thumbnail.locator('[data-carousel-status]').textContent(),'1 / 3');
 assert.equal(await liveNode('modernCarousel').locator('[data-carousel-status]').textContent(),'1 / 3','separate Carousel state is unaffected');
 assert.equal(await group.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('button')].every(button=>button.getBoundingClientRect().height>=44)),true,'thumbnail controls wrap and stay usable at the mobile width');
 // Deep link for the containing section must not override its descendant tab.
 await live.goto(base+'/p/test?creator-tab='+encodeURIComponent(ids.modernTabs+':1')+'&creator-tab='+encodeURIComponent(ids.section+':0'));
 const selectedByDeepLink=({modernId,legacyId})=>{
  const tab=(nodeId,index)=>{
   const owner=[...document.querySelectorAll('[data-node-id]')].find(node=>node.dataset.nodeId===nodeId);
   return [...(owner?.querySelectorAll('[role="tab"]')||[])].filter(item=>item.closest('[data-node-id]')===owner)[index];
  };
  return tab(modernId,1)?.getAttribute('aria-selected')==='true'&&tab(legacyId,0)?.getAttribute('aria-selected')==='true';
 };
 const deepLinkIds={modernId:ids.modernTabs,legacyId:ids.legacyTabs};
 try{await live.waitForFunction(selectedByDeepLink,deepLinkIds)}catch(error){
  const observed=await live.evaluate(({modernId,legacyId})=>{
   const state=nodeId=>{const owner=[...document.querySelectorAll('[data-node-id]')].find(node=>node.dataset.nodeId===nodeId);return{found:Boolean(owner),tabs:[...(owner?.querySelectorAll('[role="tab"]')||[])].filter(tab=>tab.closest('[data-node-id]')===owner).map(tab=>tab.getAttribute('aria-selected')),pageNodeId:owner?.getAttribute('data-page-node-id')}};
   return{url:location.href,modern:state(modernId),legacy:state(legacyId),pageErrors:document.body.dataset.testErrors||''};
  },deepLinkIds);
  console.error('deep-link tab state',JSON.stringify(observed));error.message+='; observed '+JSON.stringify(observed);throw error;
 }
 assert.equal(await liveNode('modernTabs').getByRole('tab').nth(1).getAttribute('aria-selected'),'true');
 assert.equal(await liveNode('legacyTabs').getByRole('tab').first().getAttribute('aria-selected'),'true');
 assert.deepEqual(errors,[]);
});

test('authored table offers bounded visual cell and structure editing without losing TSV or published rows',async t=>{
 const state=createEditorState(createDocument()),pageId=state.document.activePageId,root=activePage(state).rootId;
 const original=[['Név','Pont'],['A','10'],['B','2']];
 execute(state,{type:'element.add',payload:{type:'table',parentId:root,authored:true,props:{header:true,rows:original}}});
 const tableId=state.selection.primaryId;
 let draft=structuredClone(state.document),published=structuredClone(state.document),version=1;
 const posts=[],rootDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(rootDir,'.'+path);
  if(!file.startsWith(rootDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{server.closeAllConnections();if(browser)await browser.close();await new Promise(done=>server.close(done));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const errors=[];editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('live: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const select=async()=>{
  await editor.locator(`.node[data-node-id="${tableId}"]`).evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 };
 await select();
 const panel=editor.locator('.content-table-tools'),row=panel.getByRole('combobox',{name:'Táblázat sora'}),column=panel.getByRole('combobox',{name:'Táblázat oszlopa'}),cell=panel.getByRole('textbox',{name:'Kiválasztott cella'}),bulk=editor.locator('.content-schema-field[data-content-key="rows"] textarea');
 const action=name=>panel.getByRole('button',{name,exact:true}),canvas=editor.locator(`.node[data-node-id="${tableId}"] table`),publicTable=live.locator(`[data-node-id="${tableId}"] table`);
 const renderedRows=table=>table.locator('tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(cell=>cell.textContent)));
 await panel.waitFor();
 assert.equal(await action('Sor törlése').isDisabled(),true,'header cannot be accidentally removed');
 assert.equal(await action('Sor le').isDisabled(),true,'header cannot be moved into the body');
 await row.selectOption('1');await column.selectOption('0');
 assert.equal(await cell.inputValue(),'A');await cell.fill('Csapat A');
 assert.equal(await bulk.inputValue(),'Név\tPont\nCsapat A\t10\nB\t2');
 await action('Sor másolata alá').click();
 assert.equal(await row.inputValue(),'2');assert.equal(await cell.inputValue(),'Csapat A');
 await column.selectOption('1');await cell.fill('11');
 await action('Sor le').click();assert.equal(await row.inputValue(),'3');
 await action('Oszlop beszúrása utána').click();assert.equal(await column.inputValue(),'2');
 await row.selectOption('0');await cell.fill('Megjegyzés');
 await row.selectOption('3');await cell.fill('Kettő\tsor\n"idézet"');
 await action('Oszlop balra').click();
 const expected=[['Név','Megjegyzés','Pont'],['Csapat A','','10'],['B','','2'],['Csapat A','Kettő\tsor\n"idézet"','11']];
 assert.deepEqual(await renderedRows(canvas),expected,'the Canvas responds immediately with intact cell order and newlines');
 await action('Oszlop törlése').click();
 assert.equal(await canvas.locator('th').count(),2);
 await editor.locator('#undo').click();assert.deepEqual(await renderedRows(canvas),expected,'column deletion is one undoable command');
 await editor.locator('#redo').click();assert.equal(await canvas.locator('th').count(),2);
 await editor.locator('#undo').click();assert.deepEqual(await renderedRows(canvas),expected);
 // The bulk textarea can reject a transient invalid shape; structural edits
 // must not silently overwrite an unfinished or malformed paste.
 await bulk.fill('A\tB\nC');assert.equal(await bulk.getAttribute('aria-invalid'),'true');
 await action('Sor beszúrása alá').click();assert.deepEqual(await renderedRows(canvas),expected);
 assert.equal(await bulk.inputValue(),'A\tB\nC','an unfinished paste is not discarded by a visual operation');
 await bulk.press('Escape');assert.equal(await bulk.getAttribute('aria-invalid'),null);
 // The 100 × 16 contract determines limits even for bulk-imported content.
 const maxRows=Array.from({length:100},(_,i)=>Array.from({length:16},(_,j)=>`${i}-${j}`).join('\t')).join('\n');
 await bulk.fill(maxRows);assert.equal(await action('Sor beszúrása alá').isDisabled(),true);assert.equal(await action('Oszlop másolata utána').isDisabled(),true);
 await bulk.fill(expected.map(r=>r.map(value=>/["\t\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value).join('\t')).join('\n'));
 assert.deepEqual(await renderedRows(canvas),expected);assert.equal(posts.length,0,'all visual/bulk edits stay in draft memory');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);assert.deepEqual(draft.pages[pageId].nodes[tableId].props.rows,expected);
 await live.goto(base+'/p/test');await publicTable.waitFor();assert.deepEqual(await renderedRows(publicTable),original,'Save never exposes draft cell structure');
 await editor.reload();await select();await row.selectOption('3');await column.selectOption('1');assert.equal(await cell.inputValue(),expected[3][1]);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);await live.reload();await publicTable.waitFor();assert.deepEqual(await renderedRows(publicTable),expected,'the separately published mobile page preserves the authored rows');
 assert.deepEqual(errors,[]);
});

test('authored carousel rotation is opt-in and independently stops for hover, focus, reduced motion and responsive redraw',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let server;
 t.after(async()=>{if(server?.listening)server.closeAllConnections();await browser.close();if(server?.listening)await new Promise(done=>server.close(done));});
 const slides=[{src:'/first.jpg',alt:'Első kép'},{src:'/second.jpg',alt:'Második kép'},{src:'/third.jpg',alt:'Harmadik kép'}];
 const markup=(id,props={},options={})=>`<section id="${id}">${authoredNodeHtml({id,type:'carousel',metadata:{contentVersion:1},props:{items:slides.slice(),slidePicker:true,pickerStyle:'pills',...props}},options)}</section>`;
 const content=markup('a',{autoRotate:true,rotationSeconds:'5',wrapNavigation:true})+markup('b',{autoRotate:true,rotationSeconds:'8'})+markup('preview',{autoRotate:true,rotationSeconds:'5'},{preview:true})+markup('off');
 const publicRoot=resolve(import.meta.dirname,'../../public');
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/harness.html'){
   res.setHeader('content-type','text/html; charset=utf-8');
   return res.end(`<!doctype html><link rel="stylesheet" href="/editor-v2/element-content.css"><style>main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}section{min-width:0}.creator-carousel img{height:80px!important;width:100%;aspect-ratio:auto!important}.creator-carousel figure{margin:0}</style><main id="page-content">${content}</main><script type="module" src="/harness.js"></script>`);
  }
  if(url.pathname==='/harness.js'){
   res.setHeader('content-type','text/javascript');return res.end("import {initContentInteractions} from '/editor-v2/core/authored-content.js';const root=document.querySelector('#page-content');initContentInteractions(root);window.__refresh=()=>initContentInteractions(root,{refresh:true});");
  }
  const file=resolve(publicRoot,'.'+url.pathname);if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.clock.install();await page.goto(`http://127.0.0.1:${server.address().port}/harness.html`);await page.waitForFunction(()=>typeof window.__refresh==='function');
 const button=id=>page.locator(`#${id} [data-carousel-rotation]`),track=id=>page.locator(`#${id} .creator-carousel`),counter=id=>page.locator(`#${id} [data-carousel-status]`);
 assert.match(await button('a').textContent(),/leállítása/);assert.match(await button('b').textContent(),/leállítása/);
 assert.match(await button('preview').textContent(),/indítása/);assert.equal(await button('off').count(),0);
 assert.equal(await counter('a').getAttribute('aria-live'),'off');
 await page.clock.fastForward(5000);await page.waitForFunction(()=>document.querySelector('#a [data-carousel-status]').textContent==='2 / 3');
 assert.equal(await counter('b').textContent(),'1 / 3');assert.equal(await counter('preview').textContent(),'1 / 3');
 await track('a').hover();assert.match(await button('a').textContent(),/indítása/);assert.equal(await counter('a').getAttribute('aria-live'),'polite');
 await page.clock.fastForward(3000);await page.waitForFunction(()=>document.querySelector('#b [data-carousel-status]').textContent==='2 / 3');
 assert.equal(await counter('a').textContent(),'2 / 3','hover pauses one carousel only');
 await button('a').focus();await button('a').press('Enter');assert.match(await button('a').textContent(),/leállítása/);
 await track('a').focus();assert.match(await button('a').textContent(),/indítása/);await track('a').press('End');await page.waitForFunction(()=>document.querySelector('#a [data-carousel-status]').textContent==='3 / 3');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#b [data-carousel-rotation]').disabled);assert.equal(await button('a').isDisabled(),true);assert.equal(await counter('b').getAttribute('aria-live'),'polite');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>!document.querySelector('#a [data-carousel-rotation]').disabled);
 assert.match(await button('a').textContent(),/indítása/);assert.match(await button('b').textContent(),/indítása/);
 await button('a').press('Enter');await page.clock.fastForward(5000);await page.waitForFunction(()=>document.querySelector('#a [data-carousel-status]').textContent==='1 / 3');
 // The public renderer preserves exact DOM elements on responsive redraw.
 await page.evaluate(()=>{window.__removed=document.querySelector('#a');window.__removed.remove();window.__refresh()});
 await page.clock.fastForward(5000);await page.evaluate(()=>{document.querySelector('#page-content').prepend(window.__removed);window.__refresh()});
 assert.match(await button('a').textContent(),/indítása/);assert.equal(await counter('a').textContent(),'1 / 3');assert.deepEqual(errors,[]);
});

test('desktop carousel drag snaps authored and legacy slides without activating images or moving the Editor node',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let server;
 t.after(async()=>{if(server?.listening)server.closeAllConnections();await browser.close();if(server?.listening)await new Promise(done=>server.close(done))});
 const slides=[{src:'/first.jpg',alt:'Első kép',caption:'Első'},{src:'/second.jpg',alt:'Második kép',caption:'Második'},{src:'/third.jpg',alt:'Harmadik kép',caption:'Harmadik'}];
 const modern=(id,wrapNavigation=false)=>authoredNodeHtml({id,type:'carousel',metadata:{contentVersion:1},props:{items:slides.slice(),slidePicker:true,pickerStyle:'pills',wrapNavigation}});
 const legacy=(id,options={})=>renderElementContent('carousel',{version:1,items:slides.map(slide=>({...slide,label:slide.caption,content:'Dia tartalma'})),slidePicker:true,autoRotate:true,rotationSeconds:'5'},id,options);
 const content=`<section class="creator-node" id="modern">${modern('modern')}</section><section class="creator-node" id="rtl" dir="rtl">${modern('rtl',true)}</section><section id="legacy">${legacy('legacy')}</section><section id="edit" class="node"><div class="node-content creator-node" style="transform:scale(.6);transform-origin:top left">${modern('editor')}</div></section><section id="legacyPreview">${legacy('legacy-preview',{preview:true})}</section>`;
 const publicRoot=resolve(import.meta.dirname,'../../public');
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/harness.html'){
   res.setHeader('content-type','text/html; charset=utf-8');
   return res.end(`<!doctype html><link rel="stylesheet" href="/editor-v2/element-content.css"><style>main{display:grid;grid-template-columns:repeat(2,340px);gap:20px}section{min-width:0}.creator-carousel img,.visual-carousel-slide img{height:100px!important;width:100%;aspect-ratio:auto!important;background:#ddd}.creator-carousel figure{margin:0}.visual-carousel-slide[hidden]{display:none!important}.visual-carousel-slide{margin:0}.creator-image-zoom{display:block;width:100%}</style><main id="page-content">${content}</main><script type="module" src="/harness.js"></script>`);
  }
  if(url.pathname==='/harness.js'){
   res.setHeader('content-type','text/javascript');
   return res.end(`import {initContentInteractions} from '/editor-v2/core/authored-content.js';import {activateStructuredContent} from '/editor-v2/core/element-content.js';for(const id of ['modern','rtl'])initContentInteractions(document.querySelector('#'+id));activateStructuredContent(document.querySelector('#legacy'));activateStructuredContent(document.querySelector('#legacyPreview'));const editor=document.querySelector('#edit'),host=editor.querySelector('.node-content');initContentInteractions(host);window.__editorPointerDown=0;editor.addEventListener('pointerdown',()=>window.__editorPointerDown++);window.__refresh=()=>initContentInteractions(host,{refresh:true});`);
  }
  const file=resolve(publicRoot,'.'+url.pathname);if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const page=await browser.newPage({viewport:{width:1000,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 const base=`http://127.0.0.1:${server.address().port}/harness.html`;
 await page.goto(base);await page.waitForFunction(()=>typeof window.__refresh==='function');
 const track=id=>page.locator(`#${id} .creator-carousel`),counter=id=>page.locator(`#${id} [data-carousel-status]`);
 const status=async(id,value)=>page.waitForFunction(({id,value})=>document.querySelector('#'+id+' [data-carousel-status]')?.textContent===value,{id,value});
 const drag=async(locator,distance,{cancel=false}={})=>{
  const box=await locator.boundingBox();assert.ok(box);
  // Start inside the slide media, not its caption. Caption text remains
  // selectable and is intentionally not a drag surface.
  const x=box.x+(distance<0?.8:.2)*box.width,y=box.y+Math.min(20,box.height/4);
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+distance,y,{steps:10});
  assert.equal(await locator.getAttribute('data-carousel-dragging'),'');
  if(cancel)await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await locator.getAttribute('data-carousel-dragging'),null);
 };
 await drag(track('modern'),-160);await status('modern','2 / 3');
 assert.equal(await page.locator('dialog.creator-lightbox').count(),0);
 assert.equal(await page.locator('#modern [data-carousel-pill-index="1"]').getAttribute('aria-current'),'true');
 assert.equal(await counter('rtl').textContent(),'1 / 3','the next carousel is independent');
 // A genuine click on the visible image still invokes the lightbox.
 await track('modern').locator('figure').nth(1).locator('button').click();
 await page.locator('dialog.creator-lightbox[open]').waitFor();await page.locator('dialog.creator-lightbox button',{hasText:'Bezárás'}).click();
 await drag(track('modern'),-130,{cancel:true});await status('modern','2 / 3');
 assert.equal(await page.locator('dialog.creator-lightbox').count(),0,'Escape-cancelled drag does not zoom');
 await track('modern').press('Home');await status('modern','1 / 3');
 await drag(track('rtl'),160);await status('rtl','2 / 3');
 await track('rtl').press('ArrowLeft');await status('rtl','3 / 3');
 await drag(track('rtl'),160);await status('rtl','1 / 3','RTL wrap uses reading order');
 const legacyTrack=page.locator('#legacy .visual-carousel-track');
 await drag(legacyTrack,-150);
 assert.equal(await page.locator('#legacy .visual-carousel-count').textContent(),'2 / 3');
 assert.equal(await page.locator('#legacy select').inputValue(),'1');
 assert.equal(await page.locator('#legacy [data-carousel-rotation]').isDisabled(),true);
 await drag(track('edit'),-105);await status('edit','2 / 3');
 assert.equal(await page.evaluate(()=>window.__editorPointerDown),0,'an Editor drag remains inside its content rather than starting node geometry movement');
 await drag(track('edit'),105,{cancel:true});await status('edit','2 / 3');
 assert.equal(await page.locator('dialog.creator-lightbox').count(),0);
 // Legacy public rotation and explicit preview Play use separate DOM state.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(()=>!document.querySelector('#legacy [data-carousel-rotation]').disabled);
 assert.match(await page.locator('#legacy [data-carousel-rotation]').textContent(),/indítása/);
 assert.match(await page.locator('#legacyPreview [data-carousel-rotation]').textContent(),/indítása/);
 await page.clock.install();
 await page.locator('#legacyPreview [data-carousel-rotation]').click();
 await page.clock.fastForward(5000);
 assert.equal(await page.locator('#legacyPreview .visual-carousel-count').textContent(),'2 / 3');
 assert.equal(await page.locator('#legacy .visual-carousel-count').textContent(),'2 / 3');
 assert.deepEqual(errors,[]);
});

test('native list markers and numbering remain consistent in the Editor, saved draft and separately published mobile page',async t=>{
 const state=createEditorState(createDocument()),pageId=state.document.activePageId,root=activePage(state).rootId;
 const ids={};
 for(const profile of ['authored','legacy']){
  const authored=profile==='authored';
  execute(state,{type:'element.add',payload:{type:'list',parentId:root,authored,name:profile,
   props:authored?{ordered:true,items:[{text:'Első',href:'/p/test'},{text:'Második'}]}:{contentModel:{version:1,ordered:true,items:['Első','Második']}}}});
  ids[profile]=state.selection.primaryId;
 }
 let draft=structuredClone(state.document),published=structuredClone(state.document),version=1;
 const posts=[],rootDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(rootDir,'.'+path);
  if(!file.startsWith(rootDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{server.closeAllConnections();if(browser)await browser.close();await new Promise(done=>server.close(done));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const errors=[];editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('live: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const select=async profile=>{
  await editor.locator(`.node[data-node-id="${ids[profile]}"]`).evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 };
 const inspect=editor.locator('#inspectorBody'),canvas=profile=>editor.locator(`.node[data-node-id="${ids[profile]}"]`).locator('ol,ul'),publicList=profile=>live.locator(`[data-node-id="${ids[profile]}"]`).locator('ol,ul');
 const inspectList=list=>list.evaluate(el=>({tag:el.tagName,marker:getComputedStyle(el).listStyleType,start:el.getAttribute('start'),reversed:el.hasAttribute('reversed'),items:[...el.children].map(li=>li.textContent)}));
 const normal={tag:'OL',marker:'decimal',start:null,reversed:false,items:['Első','Második']};
 const roman={...normal,marker:'upper-roman',start:'8',reversed:true};
 for(const profile of ['authored','legacy']){
  await select(profile);
  const marker=inspect.getByRole('combobox',{name:'Számozott lista jelölése'}),bullet=inspect.getByRole('combobox',{name:'Felsorolás jelölése'}),start=inspect.getByRole('textbox',{name:'Kezdősorszám'}),reverse=inspect.getByRole('checkbox',{name:'Fordított számozás'}),ordered=inspect.getByRole('checkbox',{name:'Számozott lista',exact:true});
  assert.deepEqual(await inspectList(canvas(profile)),normal);
  await marker.selectOption('upper-roman');await bullet.selectOption('square');await start.fill('8');await reverse.check();
  assert.deepEqual(await inspectList(canvas(profile)),roman);
  await ordered.uncheck();assert.deepEqual(await inspectList(canvas(profile)),{...normal,tag:'UL',marker:'square'});
  await ordered.check();assert.deepEqual(await inspectList(canvas(profile)),roman,'mode switch preserves dormant counter settings');
  await start.fill('0');assert.equal(await start.getAttribute('aria-invalid'),'true');assert.deepEqual(await inspectList(canvas(profile)),roman,'rejected counter does not change canvas');
  await start.press('Escape');assert.equal(await start.inputValue(),'8');
  await reverse.uncheck();assert.deepEqual(await inspectList(canvas(profile)),{...roman,reversed:false});
  await editor.locator('#undo').click();assert.deepEqual(await inspectList(canvas(profile)),roman);
  await editor.locator('#redo').click();assert.deepEqual(await inspectList(canvas(profile)),{...roman,reversed:false});
  await editor.locator('#undo').click();assert.deepEqual(await inspectList(canvas(profile)),roman);
 }
 assert.equal(posts.length,0,'authoring does not auto-save or publish');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);
 assert.equal(draft.pages[pageId].nodes[ids.authored].props.listStart,'8');
 assert.equal(draft.pages[pageId].nodes[ids.legacy].props.contentModel.listStart,'8');
 await live.goto(base+'/p/test');for(const profile of ['authored','legacy']){await publicList(profile).waitFor();assert.deepEqual(await inspectList(publicList(profile)),normal,'draft Save does not change published content');}
 await editor.reload();for(const profile of ['authored','legacy']){await select(profile);assert.equal(await inspect.getByRole('textbox',{name:'Kezdősorszám'}).inputValue(),'8');assert.deepEqual(await inspectList(canvas(profile)),roman);}
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);await live.reload();
 for(const profile of ['authored','legacy']){await publicList(profile).waitFor();assert.deepEqual(await inspectList(publicList(profile)),roman);}
 assert.equal(await publicList('authored').getByRole('link',{name:'Első'}).getAttribute('href'),'/p/test');
 assert.deepEqual(errors,[]);
});

test('accordion and dropdown per-section starting state follows rows from real Inspector through separate mobile Publish',async t=>{
 const state=createEditorState(createDocument()),pageId=state.document.activePageId,root=activePage(state).rootId;
 const ids={};
 for(const [profile,type,authored] of [['authored','accordion',true],['dropdown','dropdown',true],['legacy','accordion',false]]){
  const source=['One','Two','Three'];
  execute(state,{type:'element.add',payload:{type,parentId:root,authored,name:profile,
   props:authored?{openFirst:true,items:source.map(title=>({title,text:`${title} body`}))}:{contentModel:{version:1,items:source.map(label=>({label,content:`${label} body`}))}}}});
  ids[profile]=state.selection.primaryId;
 }
 let draft=structuredClone(state.document),published=structuredClone(state.document),version=1;
 const posts=[],rootDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
   if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(rootDir,'.'+path);
  if(!file.startsWith(rootDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{server.closeAllConnections();if(browser)await browser.close();await new Promise(done=>server.close(done));});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
 const errors=[];editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('live: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const select=async profile=>{
  await editor.locator(`.node[data-node-id="${ids[profile]}"]`).evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
 };
 const inspect=editor.locator('#inspectorBody'),canvas=profile=>editor.locator(`.node[data-node-id="${ids[profile]}"]`),publicNode=profile=>live.locator(`[data-node-id="${ids[profile]}"]`);
 const opens=node=>node.locator('details[open] > summary').allTextContents();
 const row=(profile,index)=>profile==='legacy'?inspect.locator('.structured-item').nth(index):inspect.locator('.content-repeater[data-content-key="items"] > fieldset').nth(index);
 for(const profile of ['authored','dropdown','legacy']){
  await select(profile);
  const mode=inspect.getByRole('combobox',{name:'Kezdő nyitási mód'}),single=inspect.getByRole('checkbox',{name:'Egyszerre csak egy nyitott rész',exact:true});
  assert.deepEqual(await opens(canvas(profile)),['One']);
  await mode.selectOption('custom');assert.deepEqual(await opens(canvas(profile)),[],'custom mode without any flags starts closed');
  await row(profile,1).getByRole('checkbox',{name:'Kezdetben nyitva',exact:true}).check();
  await row(profile,2).getByRole('checkbox',{name:'Kezdetben nyitva',exact:true}).check();
  assert.deepEqual(await opens(canvas(profile)),['Two','Three']);
  if(profile!=='legacy'){
   const summary=canvas(profile).locator('summary').filter({hasText:'Two'});
   await summary.click();assert.deepEqual(await opens(canvas(profile)),['Three']);
   await inspect.getByRole('textbox',{name:profile==='authored'?'Harmonikacsoport elnevezése':'Lenyitható csoport elnevezése',exact:true}).fill('Test name '+profile);
   assert.deepEqual(await opens(canvas(profile)),['Three'],'unrelated authored redraw retains the transient preview interaction');
   await summary.click();assert.deepEqual(await opens(canvas(profile)),['Two','Three']);
  }
  await single.check();assert.deepEqual(await opens(canvas(profile)),['Two']);
  assert.equal(await row(profile,2).getByRole('checkbox',{name:'Kezdetben nyitva',exact:true}).isChecked(),true,'single-open retains the other configured flag');
  const move=row(profile,2).getByRole('button',{name:profile==='legacy'?'↑ Fel':'3. elem: Fel',exact:true});
  await move.click();assert.deepEqual(await opens(canvas(profile)),['Three'],'the configured initial flag travels with its reordered row');
  await editor.locator('#undo').click();assert.deepEqual(await opens(canvas(profile)),['Two']);
  await editor.locator('#redo').click();assert.deepEqual(await opens(canvas(profile)),['Three']);
  await single.uncheck();assert.deepEqual(await opens(canvas(profile)),['Three','Two']);
  await mode.selectOption('fallback');assert.deepEqual(await opens(canvas(profile)),['One']);
  await mode.selectOption('custom');assert.deepEqual(await opens(canvas(profile)),['Three','Two']);
 }
 assert.equal(posts.length,0,'authoring changes are kept in draft memory');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);
 for(const profile of ['authored','dropdown','legacy']){
  const props=draft.pages[pageId].nodes[ids[profile]].props,content=profile==='legacy'?props.contentModel:props;
  assert.equal(content.initialDisclosureMode,'custom');assert.deepEqual(content.items.map(item=>item.openInitially===true),[false,true,true]);
 }
 await live.goto(base+'/p/test');for(const profile of ['authored','dropdown','legacy']){await publicNode(profile).waitFor();assert.deepEqual(await opens(publicNode(profile)),['One'],'Save never publishes the new configured disclosure state');}
 await editor.reload();for(const profile of ['authored','dropdown','legacy']){
  await select(profile);assert.equal(await inspect.getByRole('combobox',{name:'Kezdő nyitási mód'}).inputValue(),'custom');assert.equal(await row(profile,1).getByRole('checkbox',{name:'Kezdetben nyitva',exact:true}).isChecked(),true);assert.deepEqual(await opens(canvas(profile)),['Three','Two']);
 }
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);await live.reload();
 for(const profile of ['authored','dropdown','legacy']){await publicNode(profile).waitFor();assert.deepEqual(await opens(publicNode(profile)),['Three','Two']);}
 await publicNode('dropdown').locator('summary').filter({hasText:'Three'}).tap();assert.deepEqual(await opens(publicNode('dropdown')),['Two']);
 assert.deepEqual(await opens(publicNode('authored')),['Three','Two'],'native disclosure state is confined to the active group');
 await live.reload();await publicNode('dropdown').waitFor();assert.deepEqual(await opens(publicNode('dropdown')),['Three','Two'],'a fresh public page uses the authored starting state, not the visitor interaction');
 assert.deepEqual(errors,[]);
});
