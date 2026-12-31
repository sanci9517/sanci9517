import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createPage,createNode} from '../../public/editor-v2/core/schema.js';

const publicRoot=resolve(import.meta.dirname,'../../public');

test('real Chromium design-check panel announces counts, filters, keyboard jumps, refreshes the live draft and ignores stale pages',async t=>{
  const model=createPage();
  const add=(type,props={},extra={})=>{
    const node=createNode(type,{parentId:model.rootId,props,...extra});model.nodes[node.id]=node;model.nodes[model.rootId].children.push(node.id);return node;
  };
  const image=add('image',{src:'https://example.test/a.png'},{metadata:{contentVersion:1},name:'Kép <img src=x onerror=alert(1)>'});
  const link=add('link',{text:'Target',href:'#missing'},{metadata:{contentVersion:1},name:'Hivatkozás'});
  const malformedLink=add('link',{text:'Hibás cél',href:'#rossz horgony'},{metadata:{contentVersion:1},name:'Hibás horgony'});
  add('heading',{text:'H1',level:'1'},{metadata:{contentVersion:1}});
  add('text',{text:'Hidden'},{visibility:{desktop:true,tablet:true,mobile:false}});
  const unexpectedRequests=[];
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><html lang="hu"><head><title>Audit test</title></head><body><main id="host"></main></body></html>')}
    if(path==='/favicon.ico')return res.writeHead(204).end();
    const file=resolve(publicRoot,'.'+path);
    if(req.method!=='GET'||!file.startsWith(publicRoot+'/editor-v2/')||extname(file)!=='.js'){
      unexpectedRequests.push([req.method,path]);return res.writeHead(403).end();
    }
    try{res.setHeader('content-type','text/javascript');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  t.after(async()=>{await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  const page=await browser.newPage();const errors=[];const outsideRequests=[];
  const base=`http://127.0.0.1:${server.address().port}`;
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(!request.url().startsWith(base))outsideRequests.push(request.url())});
  await page.goto(base);
  await page.evaluate(async model=>{
    const {createDesignAuditPanel}=await import('/editor-v2/ui/design-audit.js');
    window.model=model;window.jumps=[];window.modelBefore=JSON.stringify(model);
    window.panel=createDesignAuditPanel({getPage:()=>window.model,onJump:(id,issue)=>{window.jumps.push([id,issue.code]);return true}});
    document.querySelector('#host').append(window.panel.element);window.panel.refresh();
  },model);
  const status=page.getByRole('status');
  assert.match(await status.textContent(),/5 réteg ellenőrizve\. 2 hiba, 2 figyelmeztetés, 1 tájékoztatás/);
  const list=page.getByRole('list',{name:'Oldalellenőrzési találatok'});
  assert.equal(await list.getByRole('listitem').count(),5);
  assert.equal(await list.locator('img').count(),0,'node names must be inserted as text');
  assert.ok((await list.textContent()).includes('Kép <img src=x onerror=alert(1)>'));
  await page.getByLabel('Súlyosság').selectOption('warning');
  assert.equal(await list.getByRole('listitem').count(),2);
  const malformedFinding=list.getByRole('listitem').filter({hasText:'Hibás horgony'});
  assert.match(await malformedFinding.textContent(),/hibás az oldalbeli horgonyazonosító/);
  assert.doesNotMatch(await malformedFinding.textContent(),/rossz horgony/,'the audit never repeats the malformed raw href');
  const jump=page.getByRole('button',{name:'Ugrás az elemhez: Hivatkozás'});await jump.focus();await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(()=>window.jumps),[[link.id,'missing-anchor']]);
  assert.equal(await page.evaluate(()=>JSON.stringify(window.model)),await page.evaluate(()=>window.modelBefore));
  await page.getByLabel('Súlyosság').selectOption('error');
  assert.equal(await list.getByRole('listitem').count(),2);
  await page.evaluate(id=>{window.model.nodes[id].props.alt='Képleírás'},image.id);
  await page.getByRole('button',{name:'Újraellenőrzés'}).click();
  assert.match(await status.textContent(),/1 hiba, 2 figyelmeztetés/);assert.equal(await list.getByRole('listitem').count(),1);
  await page.getByLabel('Súlyosság').selectOption('warning');
  // Simulate switching pages before the previous result gets clicked. It must
  // not select a reused node ID from another page.
  await page.evaluate(()=>{window.model={...window.model,id:'other-page'}});
  await page.getByRole('button',{name:'Ugrás az elemhez: Hivatkozás'}).click();
  assert.match(await status.textContent(),/nem érhető el/);assert.equal((await page.evaluate(()=>window.jumps)).length,1);
  const motionParent=createNode('section',{name:'Animált szakasz',parentId:model.rootId,style:{animationName:'sanci-entry-rise'}});
  const motionChild=createNode('text',{name:'Animált gyermek',parentId:motionParent.id,props:{text:'Motion'},style:{animationName:'sanci-entry-scale'},responsive:{tablet:{animationName:'none'},mobile:{}}});
  motionParent.children=[motionChild.id];
  await page.evaluate(({original,root,parent,child})=>{window.model.id=original;window.model.nodes[parent.id]=parent;window.model.nodes[child.id]=child;window.model.nodes[root].children.push(parent.id);window.modelBefore=JSON.stringify(window.model);},{original:model.id,root:model.rootId,parent:motionParent,child:motionChild});
  await page.getByRole('button',{name:'Újraellenőrzés'}).click();const motionRow=list.getByRole('listitem').filter({hasText:'Animált gyermek'});await motionRow.waitFor();assert.match(await motionRow.textContent(),/összeadódó mozgást/);assert.match(await motionRow.textContent(),/Asztali/);assert.doesNotMatch(await motionRow.textContent(),/Tablet|Mobil/);
  const motionJump=motionRow.getByRole('button',{name:'Ugrás az elemhez: Animált gyermek'});await motionJump.focus();await page.keyboard.press('Enter');assert.deepEqual(await page.evaluate(()=>window.jumps),[[link.id,'missing-anchor'],[motionChild.id,'nested-motion-risk']]);assert.equal(await page.evaluate(()=>JSON.stringify(window.model)),await page.evaluate(()=>window.modelBefore));
  assert.deepEqual(unexpectedRequests,[]);assert.deepEqual(outsideRequests,[]);assert.deepEqual(errors,[]);
});

test('actual Visual Editor audit opens from the action palette and jumps to a draft layer without writing',async t=>{
  const model=createPage();
  model.slug='audit';
  const link=createNode('link',{name:'Broken target',parentId:model.rootId,props:{text:'Target',href:'#missing'},metadata:{contentVersion:1}});
  const routeLink=createNode('link',{name:'Broken page-only target',parentId:model.rootId,props:{text:'Broken page-only target',href:'/p/destination?private=never-display#present-anchor'},metadata:{contentVersion:1}});
  const overflowProbe=createNode('text',{name:'Overflow probe',parentId:model.rootId,props:{text:'Probe'}});
  const routeTarget=createPage({id:'route-target',name:'Céloldal',slug:'destination'});
  const routeAnchor=createNode('heading',{name:'Célhorgony',parentId:routeTarget.rootId,props:{text:'Cél',level:'2'},accessibility:{id:'present-anchor'},metadata:{contentVersion:1}});
  routeTarget.nodes[routeAnchor.id]=routeAnchor;routeTarget.nodes[routeTarget.rootId].children.push(routeAnchor.id);
  model.nodes[link.id]=link;model.nodes[routeLink.id]=routeLink;model.nodes[overflowProbe.id]=overflowProbe;model.nodes[model.rootId].children.push(link.id,routeLink.id,overflowProbe.id);
  const documentModel={type:'sanci-page-document',schemaVersion:1,siteId:'site',activePageId:model.id,revision:1,pages:{[model.id]:model,[routeTarget.id]:routeTarget}};
  const stalePageList=structuredClone(documentModel);delete stalePageList.pages[routeTarget.id].nodes[routeAnchor.id];stalePageList.pages[routeTarget.id].nodes[routeTarget.rootId].children=stalePageList.pages[routeTarget.id].nodes[routeTarget.rootId].children.filter(id=>id!==routeAnchor.id);
  const editorReads=[];
  let failTargetRefresh=false;
  const writes=[];
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data))};
    if(req.method!=='GET')writes.push([req.method,path]);
    if(path==='/api/admin/editor'){
      const url=new URL(req.url,'http://localhost'),pageId=url.searchParams.get('pageId')||model.id;editorReads.push(pageId);
      if(failTargetRefresh&&pageId===routeTarget.id){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({ok:false,error:{code:'EDITOR_PAGE_UNAVAILABLE'}}))}
      const document=structuredClone(documentModel);document.activePageId=pageId;
      return json({ok:true,data:{page:{id:pageId,document,publishedRevisionId:'existing'},revisions:[{id:'revision-1',version:1}]}});
    }
    if(path==='/api/admin/pages')return json({ok:true,data:[{id:model.id,slug:'audit',title:'Audit',revision:1,isPublished:true,content:stalePageList},{id:routeTarget.id,slug:'destination',title:'Céloldal',revision:1,isPublished:true,content:stalePageList}]});
    if(path.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(publicRoot,'.'+path);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
  const node=page.locator('.node[data-node-id="'+link.id+'"]');await node.waitFor({state:'attached'});
  const overflowNode=page.locator('.node[data-node-id="'+overflowProbe.id+'"]');await overflowNode.waitFor({state:'attached'});
  const rootNode=page.locator('.node[data-node-id="'+model.rootId+'"]');await rootNode.waitFor({state:'attached'});
  await page.keyboard.press('Control+k');
  await page.locator('#commandPaletteSearch').fill('Oldalellenőrzés');
  await page.keyboard.press('Enter');
  const dialog=page.locator('#designAuditDialog');
  await dialog.waitFor({state:'visible'});
  await page.waitForFunction(()=>/1 figyelmeztetés/.test(document.querySelector('#designAuditStatus')?.textContent||''));
  assert.match(await dialog.locator('#designAuditStatus').textContent(),/1 figyelmeztetés/);
  assert.doesNotMatch(await dialog.locator('#designAuditResults').textContent(),/\/p\/destination céloldalon nincs/,'fresh tenant Editor page model contains the anchor missing from the stale cached page list');
  assert.ok(editorReads.includes(routeTarget.id),'design audit fetches the target page through the authenticated Editor read path');
  assert.equal((await dialog.locator('#designAuditResults').textContent()).includes('private=never-display'),false,'private query values are not exposed in findings');
  failTargetRefresh=true;await dialog.getByRole('button',{name:'Újraellenőrzés'}).click();
  await page.waitForFunction(()=>/Részleges vizsgálat/.test(document.querySelector('.design-audit-note')?.textContent||''));
  assert.match(await dialog.locator('#designAuditStatus').textContent(),/tájékoztatás/,await dialog.locator('#designAuditStatus').textContent());
  assert.match(await dialog.locator('#designAuditResults').textContent(),/oldalkatalógus nem teljes/,'unavailable fresh route data produces an explicit incomplete finding instead of a stale or partial route result');
  assert.match(await dialog.locator('.design-audit-note').textContent(),/Részleges vizsgálat/);assert.match(await dialog.locator('.design-audit-note').textContent(),/Egy saját oldal dokumentuma nem ellenőrizhető/);assert.doesNotMatch(await dialog.locator('.design-audit-note').textContent(),/private=never-display|EDITOR_PAGE_UNAVAILABLE/);
  await dialog.getByRole('button',{name:'Ugrás az elemhez: Broken target'}).click();
  await dialog.waitFor({state:'hidden'});
  await node.waitFor({state:'attached'});
  assert.ok(await node.evaluate(el=>el.classList.contains('selected')));
  assert.deepEqual(writes.filter(([,path])=>path==='/api/admin/editor'||path==='/api/admin/pages'),[]);
  const xray=page.getByRole('button',{name:'Szerkezetnézet, X-ray'});
  assert.equal(await xray.getAttribute('aria-pressed'),'false');
  const writesBeforeXray=writes.length,revisionBeforeXray=await page.locator('#revision').textContent();
  await page.evaluate(({rootId,linkId,routeLinkId,overflowId})=>{const root=document.querySelector(`.node[data-node-id="${rootId}"]`);root.style.display='grid';root.style.gridTemplateColumns='48px minmax(0, 1fr)';root.style.columnGap='16px';root.style.rowGap='20px';root.style.alignContent='start';const link=document.querySelector(`.node[data-node-id="${linkId}"]`);link.style.position='relative';link.style.zIndex='7';link.style.width='48px';link.style.height='80px';link.style.margin='0';const routeLink=document.querySelector(`.node[data-node-id="${routeLinkId}"]`);routeLink.style.height='80px';routeLink.style.margin='0';const item=document.querySelector(`.node[data-node-id="${overflowId}"]`);item.style.position='static';item.style.zIndex='4';item.style.width='48px';item.style.height='80px';item.style.minWidth='0';item.style.margin='0';const content=document.createElement('span');content.textContent='A long unbroken string that must overflow the node';content.style.whiteSpace='nowrap';item.append(content);const probe=document.createElement('div');probe.className='node';probe.dataset.nodeId='viewport-overflow-probe';probe.style.cssText='position:absolute;left:1500px;top:0;width:24px;height:24px';document.querySelector('.page-canvas').append(probe)}, {rootId:model.rootId,linkId:link.id,routeLinkId:routeLink.id,overflowId:overflowProbe.id});
  await xray.click();
  assert.equal(await xray.getAttribute('aria-pressed'),'true');
  await page.waitForFunction(()=>/\d+ réteg túlcsordul/.test(document.querySelector('#structureModeStatus')?.textContent||''));
  assert.match(await page.locator('#structureModeStatus').textContent(),/csak erre a munkamenetre/);
  const overflowMarker=page.locator('.node[data-node-id="'+overflowProbe.id+'"][data-xray-overflow]');
  await overflowMarker.waitFor({state:'attached'});
  assert.equal(await overflowMarker.getAttribute('data-xray-overflow'),'x','the diagnostic reports the overflowing horizontal axis');
  assert.match(await overflowMarker.getAttribute('data-xray-label'),/Túlcsordulás X/);
  const boundaryMarker=page.locator('.node[data-node-id="viewport-overflow-probe"]');
  assert.equal(await boundaryMarker.getAttribute('data-xray-boundary-overflow'),'x','the diagnostic separately reports a rendered node crossing the active viewport boundary');
  assert.match(await boundaryMarker.getAttribute('data-xray-label'),/Vászonhatáron túl X/);
  assert.match(await page.locator('#structureModeStatus').textContent(),/1 réteg a vászonhatáron túl/,'the live status counts boundary overflow separately from inner content overflow');
  assert.match(await node.getAttribute('data-xray-stacking-reason'),/z-index: 7/,'positioned z-index contexts are identified');
  assert.match(await overflowNode.getAttribute('data-xray-stacking-reason'),/flex\/grid item z-index: 4/,'grid item z-index contexts are identified independently');
  assert.match(await page.locator('#structureModeStatus').textContent(),/3 stacking context/,'the accessible live status counts the root and both diagnosed contexts');
  const gap=page.locator('.structure-gap-overlay .structure-gap-band[data-axis=x]').first();await gap.waitFor({state:'attached'});
  assert.equal(await rootNode.getAttribute('data-xray-gap-count'),'2','both the 16 px column gap and the 20 px row gap are measured');
  assert.equal(await gap.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.ok(Math.abs(await gap.evaluate(el=>parseFloat(el.style.width))-16)<1);
  const rowGap=page.locator('.structure-gap-overlay .structure-gap-band[data-axis=y]').first();await rowGap.waitFor({state:'attached'});
  assert.equal(await rowGap.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.ok(Math.abs(await rowGap.evaluate(el=>parseFloat(el.style.height))-20)<1,'the X-ray measures the declared grid row gap in screen pixels');
  assert.match(await page.locator('#structureModeStatus').textContent(),/2 mért elemköz/);
  const overlay=await node.evaluate(el=>({
    mode:el.closest('#canvas').dataset.structureMode,
    label:el.dataset.xrayLabel,
    pseudo:getComputedStyle(el,'::before').content,
    pseudoPointerEvents:getComputedStyle(el,'::before').pointerEvents
  }));
  assert.equal(overlay.mode,'xray');
  assert.match(overlay.label,/link · block\/static · M /);
  assert.match(overlay.label,/ P .* · G /);
  assert.match(overlay.label,/SC: .*z-index: 7/);
  assert.match(overlay.pseudo,/link/,'the visual overlay exposes the diagnostic label as non-interactive CSS text');
  assert.equal(overlay.pseudoPointerEvents,'none');
  assert.match(await rootNode.evaluate(el=>getComputedStyle(el,'::before').borderColor),/243, 201, 105/,'stacking contexts have a distinct X-ray outline/label color');
  assert.equal(await page.locator('#canvas').getAttribute('data-structure-measuring'),null,'measurement-only CSS is removed after the read');
  await xray.focus();assert.equal(await xray.evaluate(el=>document.activeElement===el),true);await xray.press('Enter');
  assert.equal(await xray.getAttribute('aria-pressed'),'false','the semantic toggle supports native Enter-key activation');
  assert.equal(await page.locator('.structure-gap-overlay').count(),0);
  assert.equal(await rootNode.getAttribute('data-xray-gap-count'),null);
  assert.equal(await node.getAttribute('data-xray-stacking-context'),null,'turning X-ray off clears editor-only stacking markers');
  assert.equal(await node.getAttribute('data-xray-stacking-reason'),null);
  assert.equal(await boundaryMarker.getAttribute('data-xray-boundary-overflow'),null,'turning X-ray off clears transient boundary markers');
  assert.doesNotMatch(await node.getAttribute('data-xray-label')||'',/SC:/,'the stored overlay label returns to its original value');
  assert.equal(await page.locator('#canvas').getAttribute('data-structure-mode'),null);
  await page.setViewportSize({width:375,height:800});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'the responsive X-ray toolbar adds no horizontal page overflow on mobile');
  assert.equal(await page.locator('#revision').textContent(),revisionBeforeXray);
  assert.equal(writes.length,writesBeforeXray,'diagnostics do not Save, Publish, or mutate the page model');
  assert.deepEqual(errors,[]);
});
