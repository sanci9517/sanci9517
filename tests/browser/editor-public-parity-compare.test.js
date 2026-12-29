import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createPage,createNode} from '../../public/editor-v2/core/schema.js';

const publicRoot=resolve(import.meta.dirname,'../../public');

test('Canvas to public parity opens the bound draft in a separate tab and reports read-only geometry differences',async t=>{
 const canvasPage=createPage();canvasPage.slug='parity-check';canvasPage.title='Paritás';
 canvasPage.nodes[canvasPage.rootId].metadata={...canvasPage.nodes[canvasPage.rootId].metadata,rootStyleVersion:1};
 canvasPage.nodes[canvasPage.rootId].style={width:'1440px'};
 const target=createNode('text',{name:'Paritás próba',parentId:canvasPage.rootId,props:{text:'Teszt tartalom'}});
 target.style={position:'relative',left:'0px',top:'0px',width:'120px',height:'48px',paddingLeft:'4px',fontFamily:'Arial',color:'#123456',backgroundColor:'#ffffff',borderWidth:'2px',borderStyle:'solid',borderColor:'#123456',borderRadius:'10px',boxShadow:'0 2px 4px #000000',textTransform:'uppercase',textDecoration:'underline',textDecorationColor:'#123456',textShadow:'0 1px 2px #000000'};
 canvasPage.nodes[target.id]=target;canvasPage.nodes[canvasPage.rootId].children.push(target.id);
 const layoutTarget=createNode('section',{name:'Elrendezési próba',parentId:canvasPage.rootId});layoutTarget.style={display:'grid',gridTemplateColumns:'1fr 2fr',gap:'12px'};canvasPage.nodes[layoutTarget.id]=layoutTarget;canvasPage.nodes[canvasPage.rootId].children.push(layoutTarget.id);
 const flexTarget=createNode('section',{name:'Flex próba',parentId:canvasPage.rootId});flexTarget.style={display:'flex',flexDirection:'row',flexWrap:'nowrap',justifyContent:'flex-start',gap:'8px'};canvasPage.nodes[flexTarget.id]=flexTarget;canvasPage.nodes[canvasPage.rootId].children.push(flexTarget.id);
 const overflowTarget=createNode('section',{name:'Túlcsordulási próba',parentId:canvasPage.rootId});overflowTarget.style={overflowX:'auto'};canvasPage.nodes[overflowTarget.id]=overflowTarget;canvasPage.nodes[canvasPage.rootId].children.push(overflowTarget.id);
 const publicPage=structuredClone(canvasPage);publicPage.nodes[target.id].style.left='28px';publicPage.nodes[target.id].style.fontFamily='Inter';publicPage.nodes[target.id].style.color='#654321';publicPage.nodes[target.id].style.backgroundColor='#eeeeee';publicPage.nodes[target.id].style.borderWidth='1px';publicPage.nodes[target.id].style.borderStyle='dashed';publicPage.nodes[target.id].style.borderColor='#654321';publicPage.nodes[target.id].style.borderRadius='4px';publicPage.nodes[target.id].style.boxShadow='0 0 1px #ffffff';publicPage.nodes[target.id].style.textTransform='none';publicPage.nodes[target.id].style.textDecoration='none';publicPage.nodes[target.id].style.textDecorationColor='#654321';publicPage.nodes[target.id].style.textShadow='none';
 publicPage.nodes[layoutTarget.id].style.gridTemplateColumns='2fr 1fr';publicPage.nodes[flexTarget.id].style.flexWrap='wrap';publicPage.nodes[overflowTarget.id].style.overflowX='hidden';
 const documentModel={type:'sanci-page-document',schemaVersion:1,siteId:'site',activePageId:canvasPage.id,revision:4,pages:{[canvasPage.id]:canvasPage}};
 const writes=[],errors=[],requests=[],unexpectedRequests=[],binding='a'.repeat(64),pageId=canvasPage.id;
 let publicPageGate=null;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),path=url.pathname;requests.push(url.pathname+url.search);
  const json=data=>{res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');return res.end(JSON.stringify(data))};
  if(req.method!=='GET')writes.push([req.method,path]);
  if(path==='/api/admin/editor')return json({ok:true,data:{page:{id:pageId,slug:'parity-check',title:'Paritás',description:'',document:documentModel,publishedRevisionId:'existing',revision:4},revisions:[]}});
  if(path==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'parity-check',title:'Paritás',revision:4,isPublished:true,publishedRevisionId:'existing'}]});
  if(path==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
  if(path==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
  if(path==='/api/public/presentation')return json({ok:true,data:{tokens:{}}});
  if(path==='/api/public/pages'){if(publicPageGate)await publicPageGate;return json({ok:true,data:{id:pageId,slug:'parity-check',title:'Paritás',description:'',content:publicPage,preview:{binding,pageId}}})}
  if(path==='/p/parity-check'){
   let html=await readFile(resolve(publicRoot,'visual-page.html'),'utf8');
   html=html.replace('</head>',`<meta name="sanci-draft-binding" content="${binding}"><meta name="sanci-draft-page-id" content="${pageId}"><style>#content-canvas [data-node-id="${target.id}"]{padding-left:12px!important;font-size:22px!important}</style></head>`).replace('data-sanci-shell="__SANCI_SHELL__"','data-sanci-shell="0"');
   res.setHeader('content-type','text/html');res.setHeader('cache-control','private, no-store');return res.end(html);
  }
  if(path.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Teszt'}});
  const file=resolve(publicRoot,'.'+path);
  if(!file.startsWith(publicRoot+'/')){unexpectedRequests.push(path);return res.writeHead(403).end()}
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:900}}),editor=await context.newPage();editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));
 await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
 const canvasNode=editor.locator('.node[data-node-id="'+target.id+'"]');await canvasNode.waitFor({state:'attached'});
 const writesBeforeComparison=writes.length,previewPromise=context.waitForEvent('page');
 const dialog=editor.locator('#publicParityDialog');
 await editor.getByRole('button',{name:'Publikus összevetés'}).click();await dialog.waitFor({state:'visible'});
 const preview=await previewPromise;preview.setDefaultTimeout(15000);preview.on('pageerror',error=>errors.push('preview page: '+error.message));preview.on('console',message=>{if(message.type()==='error')errors.push('preview console: '+message.text())});
 await preview.waitForURL(/\/p\/parity-check\?/);await preview.waitForSelector('#previewCompare');
 assert.match(new URL(preview.url()).searchParams.get('inspectChannel')||'',/^sanci9517-editor-parity-[a-f0-9]{64}$/);
 try{await editor.waitForFunction(()=>/réteg összevetve/.test(document.querySelector('#publicParityStatus')?.textContent||''),{timeout:5000})}catch{const frames=await Promise.all(preview.frames().map(async frame=>({url:frame.url(),state:await frame.evaluate(()=>({width:innerWidth,params:location.search,metaPage:document.querySelector('meta[name="sanci-draft-page-id"]')?.content,metaBinding:!!document.querySelector('meta[name="sanci-draft-binding"]')?.content,canvas:document.querySelector('#content-canvas')?.innerText,body:document.body?.innerText.slice(0,500)})).catch(error=>({error:error.message}))})));throw new Error(`No parity response. Status=${await editor.locator('#publicParityStatus').textContent()}; preview=${preview.url()}; frames=${JSON.stringify(frames)}; requests=${JSON.stringify(requests.filter(path=>path.includes('/api/public/pages')))}; errors=${JSON.stringify(errors)}`)}
 assert.match(await editor.locator('#publicParityStatus').textContent(),/eltérés/);
 const result=editor.getByRole('button',{name:/Eltérő geometria.*Paritás próba/});await result.waitFor({state:'visible'});
 assert.match(await result.textContent(),/bal belső térköz/,'the parity result calls out a box-model difference alongside geometry');
 assert.match(await result.textContent(),/betűméret/,'the parity result calls out a typography difference alongside geometry');
 assert.match(await result.textContent(),/betűcsalád/,'an explicitly authored font-family difference is reported');
 assert.match(await result.textContent(),/szövegszín/,'an explicitly authored text-color difference is reported');
 assert.match(await result.textContent(),/háttérszín/,'an explicitly authored background difference is reported');
 assert.match(await result.textContent(),/további \d+ stíluseltérés/,'additional visual differences are counted instead of being silently dropped');
 const visibleResults=await dialog.locator('#publicParityResults li').allTextContents();
 assert.equal(visibleResults.filter(text=>text.includes('Elrendezési próba')).length,1,'new Inspector layout properties are attributed to their authored layer');
 assert.ok(visibleResults.some(text=>text.includes('Oszlopok:')&&text.includes(' → ')),'Grid track differences use the existing Inspector label and computed values');
 assert.ok(visibleResults.some(text=>text.includes('Flex próba')&&text.includes('flex tördelése: nowrap → wrap')),'Flex wrapping differences use the existing Inspector label and computed values');
 assert.ok(visibleResults.some(text=>text.includes('Vízszintes túlcsordulás: auto → hidden')),'overflow differences use the existing Inspector label and computed values');
 assert.equal(visibleResults.length,4,'the root wrapper default is aligned; only the deliberately shifted authored layers are reported');
 const previewFrame=preview.locator('iframe[data-preview-viewport="desktop"]');await previewFrame.waitFor({state:'attached'});
 const editorRootLayout=await editor.locator('.node[data-node-id="'+canvasPage.rootId+'"]').evaluate(el=>({display:getComputedStyle(el).display,direction:getComputedStyle(el).flexDirection,gap:getComputedStyle(el).gap,minHeight:getComputedStyle(el).minHeight,height:el.getBoundingClientRect().height}));
 const publicRootLayout=await previewFrame.evaluate(el=>{const root=el.contentDocument.querySelector('#content-canvas');return {display:getComputedStyle(root).display,direction:getComputedStyle(root).flexDirection,gap:getComputedStyle(root).gap,minHeight:getComputedStyle(root).minHeight,height:root.getBoundingClientRect().height}});
 assert.deepEqual(editorRootLayout,publicRootLayout,'the virtual public root and the Canvas root use the same base layout and dimensions');
 assert.match(await previewFrame.getAttribute('src'),/inspectChannel=sanci9517-editor-parity-[a-f0-9]{64}/);
 assert.deepEqual(writes.slice(writesBeforeComparison),[],'opening a comparison never writes preferences or content');
 const changeHeight=height=>editor.evaluate(value=>{
  document.querySelector('#canvasHeight').value=String(value);
  document.querySelector('#applyCanvasWidth').click();
 },height);
 await changeHeight(780);
 await result.click();
 assert.ok(await dialog.isVisible(),'stale result must not select a layer');
 assert.equal(await dialog.locator('#publicParityResults li').count(),0);
 const refreshed=context.waitForEvent('page');
 await editor.locator('#refreshPublicParity').click();
 const updated=await refreshed;
 await result.waitFor({state:'visible'});
 assert.equal(await updated.locator('iframe[data-preview-viewport="desktop"]').evaluate(el=>el.contentWindow.innerHeight),780);
 await result.click();await dialog.waitFor({state:'hidden'});
 assert.ok(await canvasNode.evaluate(element=>element.classList.contains('selected')));
 assert.deepEqual(writes.slice(writesBeforeComparison).filter(([,path])=>path!=='/api/admin/editor/preferences'),[],'resizing and selecting a result never Save or Publish');
 {
  await editor.locator('#openInspector').click();
  await editor.locator('.inspector-group-title').filter({hasText:'Geometria'}).click();
  const widthControl=editor.locator('.typed-inspector-field[data-property-id="size.width"]');
  let releaseDirtySnapshot;
  publicPageGate=new Promise(resolve=>{releaseDirtySnapshot=resolve});
  const dirtyPreviewPromise=context.waitForEvent('page');
  await editor.getByRole('button',{name:'Publikus összevetés'}).click();
  const dirtyPreview=await dirtyPreviewPromise;await dirtyPreview.waitForURL(/\/p\/parity-check\?/);
  await widthControl.locator('select:not(.property-token-picker)').selectOption('px');
  await widthControl.locator('input[type="number"]').fill('160');
  await widthControl.locator('input[type="number"]').press('Tab');
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Nem mentett'));
  releaseDirtySnapshot();publicPageGate=null;
  await editor.waitForFunction(()=>/mentési állapot|réteg összevetve/.test(document.querySelector('#publicParityStatus')?.textContent||''));
  assert.match(await editor.locator('#publicParityStatus').textContent(),/mentési állapot vagy a képernyőméret közben megváltozott/);
  assert.equal(await dialog.locator('#publicParityResults li').count(),0,'a late public response is rejected after the canvas becomes dirty');
  await editor.locator('#closePublicParity').click();
  const previewCountWhileDirty=requests.filter(path=>path.startsWith('/p/parity-check?')).length;
  await editor.getByRole('button',{name:'Publikus összevetés'}).click();await dialog.waitFor({state:'visible'});
  assert.match(await editor.locator('#publicParityStatus').textContent(),/csak tiszta, elmentett vászonnal/,'an unsaved canvas cannot be compared to an older server snapshot');
  assert.equal(requests.filter(path=>path.startsWith('/p/parity-check?')).length,previewCountWhileDirty,'the dirty-state guard does not open a stale preview');
  await editor.locator('#closePublicParity').click();await editor.reload();
 }
 assert.deepEqual(unexpectedRequests,[]);assert.deepEqual(errors,[]);
 let releaseHeight;
 publicPageGate=new Promise(resolve=>{releaseHeight=resolve});
 const pendingHeight=context.waitForEvent('page');
 await editor.getByRole('button',{name:'Publikus összevetés'}).click();
 await (await pendingHeight).waitForURL(/parity-check/);
 await changeHeight(810);
 releaseHeight();publicPageGate=null;
 await editor.waitForFunction(()=>document.querySelector('#publicParityStatus').textContent.includes('képernyőméret közben'));
 assert.equal(await dialog.locator('#publicParityResults li').count(),0);
 await editor.locator('#closePublicParity').click();
 let releasePublicPage;
 publicPageGate=new Promise(resolve=>{releasePublicPage=resolve});
 const stalePreviewPromise=context.waitForEvent('page');
 await editor.getByRole('button',{name:'Publikus összevetés'}).click();
 const stalePreview=await stalePreviewPromise;
 await stalePreview.waitForURL(/\/p\/parity-check\?/);
 await editor.evaluate(()=>document.querySelector('.canvas-device-btn[data-device="mobile"]').click());
 releasePublicPage();publicPageGate=null;
 await editor.waitForFunction(()=>/képernyőméret közben megváltozott/.test(document.querySelector('#publicParityStatus')?.textContent||''));
 assert.equal(await dialog.locator('#publicParityResults li').count(),0,'a late desktop snapshot is never shown for the mobile canvas');
 assert.deepEqual(writes.slice(writesBeforeComparison).filter(([,path])=>path!=='/api/admin/editor/preferences'),[],'rejecting a stale snapshot never writes the page or publishes it');
 await editor.locator('#closePublicParity').click();
 const unbound=await context.newPage();
 await unbound.addInitScript(()=>{window.__parityChannelsCreated=0;const Native=window.BroadcastChannel;window.BroadcastChannel=class extends Native{constructor(name){super(name);window.__parityChannelsCreated++}}});
 await unbound.goto(`http://127.0.0.1:${server.address().port}/p/parity-check?preview=1&embed=1&inspectChannel=sanci9517-editor-parity-short`);
 await unbound.waitForSelector('#content-canvas');
 await unbound.waitForTimeout(100);
 assert.equal(await unbound.evaluate(()=>window.__parityChannelsCreated),0,'public geometry is never broadcast for a malformed or unbound inspection channel');
 assert.deepEqual(writes.slice(writesBeforeComparison).filter(([,path])=>path!=='/api/admin/editor/preferences'),[],'dirty parity guards never Save or Publish');
});

// D-06: use exact same saved model on both sides, including the legacy
// palette-created Section/Heading which previously produced the reported
// -120/-444, +25/+25/-170/+20.59 CSS-pixel deltas at 1440px.
for(const {authored,siteId,dynamic=false} of [{authored:false,siteId:'site-default'},{authored:true,siteId:'site-default'},{authored:true,siteId:'other-site'},{authored:true,siteId:'site-default',dynamic:true},{authored:true,siteId:'site-default',dynamic:'week'},{authored:true,siteId:'site-default',dynamic:'next'},{authored:true,siteId:'site-default',dynamic:'failed'},{authored:true,siteId:'site-default',dynamic:'horizontal'}])test('Ordinary draft geometry matches public renderer at every selected viewport ('+siteId+', '+(typeof dynamic==='string'?dynamic+' visitor mode':dynamic?'dynamic visitor comparison':authored?'authored':'legacy palette')+') even with selected resize controls',async t=>{
 const model=createPage({id:dynamic==='week'?'12345678-4321-4234-8234-123456789012':'geometry-page',name:'Geometry',slug:'geometry'});
 const root=model.nodes[model.rootId];root.metadata={editorRootVersion:1};
 const section=createNode('section',{name:'Section',parentId:root.id,metadata:authored?{contentVersion:1}:{}});
 const heading=createNode('heading',{name:'Heading',parentId:section.id,props:{text:'Tényleges geometria',...(authored?{level:1}:{})},metadata:authored?{contentVersion:1}:{}});
 root.children.push(section.id);section.children.push(heading.id);model.nodes[section.id]=section;model.nodes[heading.id]=heading;
 const schedule=dynamic?createNode('schedule',{parentId:root.id,props:{schedule:{mode:dynamic==='week'?'week':['next','horizontal'].includes(dynamic)?'next':'upcoming',limit:2,statuses:['scheduled'],nextCardLayout:dynamic==='horizontal'?'horizontal':'classic'}}}):null;
 const form=dynamic?createNode('form',{name:'Próba űrlap',parentId:root.id,props:{formId:'12345678-1234-4234-8234-123456789012'},metadata:{contentVersion:1}}):null;
 if(dynamic)for(const node of [schedule,form]){model.nodes[node.id]=node;root.children.push(node.id)}
 const doc={type:'sanci-page-document',schemaVersion:1,siteId,activePageId:model.id,revision:4,pages:{[model.id]:model}},binding='a'.repeat(64),writes=[];
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const json=data=>{res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(JSON.stringify(data))};
  if(req.method!=='GET')writes.push([req.method,path]);
  if(path==='/api/admin/editor')return json({ok:true,data:{page:{id:model.id,slug:model.slug,title:model.name,document:doc,revision:4},revisions:[]}});
  if(path==='/api/admin/pages')return json({ok:true,data:[{id:model.id,slug:model.slug,title:model.name,revision:4,isPublished:false}]});
  if(path==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
  if(path==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
  if(path==='/api/public/presentation')return json({ok:true,data:{tokens:{}}});
  if(path==='/api/public/schedule'&&dynamic==='failed')return res.writeHead(503).end();
  if(path==='/api/public/schedule'&&dynamic)return json({ok:true,data:[{id:'event-fixture',title:'Valós látogatói tesztesemény',platform:'Twitch',status:'scheduled',startsAt:(dynamic==='week'?(new URL(req.url,'http://localhost').searchParams.get('weekStart')||'2099-12-01'):'2099-12-01')+'T10:00:00',notes:'Fixture',url:'https://example.test/stream'}]});
  if(path==='/api/public/pages')return json({ok:true,data:{id:model.id,slug:model.slug,title:model.name,description:'',content:model,preview:{binding,pageId:model.id}}});
  if(path==='/p/geometry'){
   const html=(await readFile(resolve(publicRoot,'visual-page.html'),'utf8')).replace('</head>',`<meta name="sanci-draft-binding" content="${binding}"><meta name="sanci-draft-page-id" content="${model.id}"></head>`).replace('data-sanci-shell="__SANCI_SHELL__"', 'data-sanci-shell="'+(siteId==='site-default'?'1':'0')+'"');
   res.setHeader('content-type','text/html');res.setHeader('cache-control','private, no-store');return res.end(html);
  }
  if(path.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Teszt'}});
  const file=resolve(publicRoot,'.'+path);if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;t.after(async()=>{await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:900}}),editor=await context.newPage();editor.setDefaultTimeout(15000);
 await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
 const ids=[root.id,section.id,heading.id],headingNode=editor.locator('.node[data-node-id="'+heading.id+'"]');
 await headingNode.click({position:{x:5,y:5}});
 if(dynamic)await editor.evaluate(()=>{
  window.__visitorStates=[];window.__visitorScheduleMeasurements=[];
  const remove=Element.prototype.remove;Element.prototype.remove=function(){
   if(this.matches?.('[data-visitor-comparison="1"]'))window.__visitorScheduleMeasurements.push([...this.querySelectorAll('.visual-schedule,.visual-schedule *')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,cls:e.className,w:r.width,h:r.height,font:s.fontFamily,size:s.fontSize,weight:s.fontWeight,line:s.lineHeight,margin:s.margin,padding:s.padding,wrap:s.whiteSpace,display:s.display}}));
   return remove.call(this);
  };
  new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n instanceof Element&&n.matches('[data-visitor-comparison="1"]'))window.__visitorStates.push({text:n.textContent,inert:n.inert,fields:n.querySelectorAll('form,input,textarea,.schedule-preview-source-refresh').length})}).observe(document.querySelector('#canvas'),{childList:true});
 });
 const rects=(ids,selector)=>ids.map(id=>{const e=document.querySelector(selector+'[data-node-id="'+CSS.escape(id)+'"]'),r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]});
 for(const [width,height] of [[720,580],[960,720],[390,520],[1440,900]]){
  if(!await editor.locator('#canvasWidth').isVisible())await editor.locator('#canvasMode').click();
  await editor.locator('#canvasWidth').fill(String(width));await editor.locator('#canvasHeight').fill(String(height));await editor.locator('#applyCanvasWidth').click();
  assert.equal(await headingNode.locator('[contenteditable="true"]').count(),0,'only selection, not inline editing surface');
  assert.equal(await headingNode.locator('.canvas-resize-handle[data-node-id="'+heading.id+'"]').count(),1,'Editor interaction control has duplicate marker but must not be measured');
  const device=await editor.locator('.page-canvas').getAttribute('data-device'),before=writes.length,previewP=context.waitForEvent('page');await editor.locator('#openPublicParity').click();
  const preview=await previewP,iframe=preview.locator('iframe[data-preview-viewport="'+device+'"]'),frame=preview.frameLocator('iframe[data-preview-viewport="'+device+'"]');
  await frame.getByText('Tényleges geometria',{exact:true}).waitFor();assert.deepEqual(await iframe.evaluate(el=>[el.contentWindow.innerWidth,el.contentWindow.innerHeight]),[width,height]);
  await editor.waitForFunction(()=>/réteg összevetve|nem egyértelmű|megváltozott|sikertelen/.test(document.querySelector('#publicParityStatus')?.textContent||''));
  const parityStatus=await editor.locator('#publicParityStatus').textContent();
  let diagnosis=null;if(dynamic&&!/Nincs mért eltérés/.test(parityStatus)){diagnosis={canvas:await editor.evaluate(()=>window.__visitorScheduleMeasurements.at(-1)),visitor:await frame.locator('.visual-schedule').evaluate(e=>[e,...e.querySelectorAll('*')].map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return{tag:n.tagName,cls:n.className,w:r.width,h:r.height,font:s.fontFamily,size:s.fontSize,weight:s.fontWeight,line:s.lineHeight,margin:s.margin,padding:s.padding,wrap:s.whiteSpace,display:s.display}}))};}
  assert.match(parityStatus,/Nincs mért eltérés/,JSON.stringify({width,height,rows:await editor.locator('#publicParityResults li').allTextContents(),diagnosis}));
  if(dynamic){
   const canvasScheduleFont=await editor.evaluate(()=>window.__visitorScheduleMeasurements.at(-1)?.[0]?.font);
   const publicScheduleFont=await frame.locator('.visual-schedule').evaluate(el=>getComputedStyle(el).fontFamily);
   assert.equal(canvasScheduleFont,publicScheduleFont,'visitor Schedule must inherit the same actual page font, no site-specific override');
   const visitor=await editor.evaluate(()=>window.__visitorStates.at(-1));
   assert.ok(visitor&&visitor.inert);assert.match(visitor.text,dynamic==='failed'?/Az adásrend átmenetileg nem tölthető be/:/Valós látogatói tesztesemény/);assert.match(visitor.text,dynamic==='week'?/Az űrlap beküldése előnézetben ki van kapcsolva/:/A beküldési űrlap a publikált verziót használja/);
   assert.equal(visitor.fields,0);assert.equal(await editor.locator('[data-visitor-comparison]').count(),0);
   assert.equal(await editor.locator('.schedule-preview-source-refresh').count(),1,'authoring controls remain available');
   assert.equal(await editor.locator('.page-canvas').getByText('Valós látogatói tesztesemény',{exact:true}).count(),0,'comparison does not modify authoring source cache');
   assert.deepEqual(writes.slice(before).filter(([,path])=>path!=='/api/admin/editor/preferences'),[]);
   await preview.close();await editor.locator('#closePublicParity').click();continue;
  }
  const canvasRects=await editor.evaluate(([ids,read])=>(0,eval)(read)(ids,'.node'),[ids,rects.toString()]);
  const publicRects=await frame.locator('body').evaluate((_,[ids,read])=>(0,eval)(read)(ids,'').map(r=>r),[ids,rects.toString()]);
  const relative=(rs,scale=1)=>rs.map(([x,y,w,h])=>[(x-rs[0][0])/scale,(y-rs[0][1])/scale,w/scale,h/scale]);
  const zoom=await editor.locator('.page-canvas').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a);
  const a=relative(canvasRects,zoom),b=relative(publicRects);
  for(let i=0;i<a.length;i++)for(let j=0;j<a[i].length;j++)assert.ok(Math.abs(a[i][j]-b[i][j])<=1,`Geometry ${width}×${height}, node ${ids[i]}, column ${j}: ${a[i][j]} versus ${b[i][j]}`);
  assert.deepEqual(writes.slice(before).filter(([,path])=>path!=='/api/admin/editor/preferences'),[],'comparison never saves or publishes; viewport preference PUT may settle asynchronously');
  await preview.close();await editor.locator('#closePublicParity').click();
 }
 if(authored&&siteId==='site-default'){
  await headingNode.locator('.canvas-edit-text').click();await headingNode.locator('.plain-text-inline-surface').waitFor();
  const count=context.pages().length;await editor.locator('#openPublicParity').click();
  assert.match(await editor.locator('#publicParityStatus').textContent(),/közvetlen szövegszerkesztést/);
  assert.equal(context.pages().length,count,'editor-only inline geometry must not start a comparison');
  await editor.locator('#closePublicParity').click();
 }
 assert.deepEqual(writes.filter(([,path])=>path!=='/api/admin/editor/preferences'),[],'only viewport preference writes may occur');
});

test('D06 manual regression: classic scrollbar, native Flex/Grid, fixed-height multiline text and complex invitation agree at 1px',async t=>{
 const p=createPage({name:'D06 fixture',slug:'d06-fixture'}),root=p.nodes[p.rootId];root.metadata.editorRootVersion=1;root.style.minHeight='95vh'; // Persisted modern root uses implicit authored foreground/background, like owner r34.
 const add=(type,parent,props={},style={},metadata={})=>{const x=createNode(type,{parentId:parent.id,props,style,metadata});p.nodes[x.id]=x;parent.children.push(x.id);return x;};
 const text='Hosszú próbacímsor, amely számos szóból áll, ezért kétsoros megjelenítéskor a harmadik és minden későbbi sor nem látható.';
 const heading=add('heading',root,{text,level:2});heading.responsive.mobile={width:'320px',height:'104px',fontFamily:'Arial',fontSize:'32px',fontWeight:'700',textAlign:'center',lineClamp:'2',textOverflow:'ellipsis',borderWidth:'2px',borderStyle:'solid',borderColor:'#112233',color:'#aa2244'};
 const explicitHeading=add('heading',root,{text:'Második próbacím',level:2});explicitHeading.responsive.mobile={color:'#aa0033',textShadow:'0 1px 2px #abcdef'};
 const flex=add('flex',root,{}, {display:'flex'}),grid=add('grid',flex,{}, {display:'grid'});grid.responsive.mobile={rowGap:'12px'};
 add('richtext',grid,{richText:{schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Szintetikus próbaszöveg első bekezdés.\nMásodik próbasor.',marks:[]}]}]}});
 add('sponsor',root,{target:'_self',columns:'4',title:'Szintetikus felhívás',headingLevel:'2',description:'Hosszabb technikai tesztszöveg a látogatói elrendezés ellenőrzésére, nem valós szponzor.',sponsorPurpose:'invitation',sponsorInvitationStyle:'handwritten',ctaLabel:'Tovább',href:'#test-anchor',sponsorLayout:'loop',sponsorCardWidth:'standard',sponsorMotionSpeed:'normal',sponsorMotionDirection:'left',sponsorMotionGap:'normal',sponsorEdgeFade:'none',items:[],text:'Sponsor'}, {}, {contentVersion:1});
 add('text',root,{text:'Elkülönített teszt'}, {height:'320px'});
 const search=add('search',root,{ariaLabel:'QA keresés',placeholder:'Oldalcím',buttonText:'Keresés'},{},{contentVersion:1});
 const dropdown=add('dropdown',root,{ariaLabel:'QA lenyíló',items:[{title:'QA rész',text:''}],openFirst:false},{},{contentVersion:1});
 const nestedSearch=add('search',dropdown,{ariaLabel:'QA belső keresés',placeholder:'Oldalcím',buttonText:'Keresés'},{},{contentVersion:1});
 add('button',dropdown,{text:'QA gomb',href:'#test-anchor'}, {}, {contentVersion:1});
 const footer=add('flex',root,{}, {display:'flex',flexDirection:'row',justifyContent:'space-between',color:'#224466',textShadow:'0 1px 2px #123456'});
 const spaced=add('text',footer,{text:'A  B  C'}, {fontSize:'12px',fontWeight:'800',letterSpacing:'0.13em'});
 const nestedHeading=add('heading',footer,{text:'Keskeny címsor',level:2},{fontSize:'25px'});
 const doc={type:'sanci-page-document',schemaVersion:1,siteId:'site-default',activePageId:p.id,revision:4,pages:{[p.id]:p}},binding='a'.repeat(64),writes=[];
 let forceInheritedMismatch=false;
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),json=d=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(d))};const path=u.pathname;if(req.method!=='GET')writes.push([req.method,path]);
  if(path==='/api/admin/editor')return json({ok:true,data:{page:{id:p.id,slug:p.slug,title:p.name,revision:4,document:doc},revisions:[]}});
  if(path==='/api/admin/pages')return json({ok:true,data:[{id:p.id,slug:p.slug,title:p.name,revision:4,isPublished:false}]});
  if(path==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
  if(path==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'local',role:'admin',displayName:'QA'}}});
  if(path==='/api/public/pages')return json({ok:true,data:{id:p.id,slug:p.slug,title:p.name,description:'',content:p,preview:{binding,pageId:p.id}}});
  if(path.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'QA'}});
  const file=resolve(publicRoot,'.'+(path==='/p/'+p.slug?'/visual-page.html':path));if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
  try{let data=await readFile(file);if(path==='/p/'+p.slug)data=String(data).replace('__SANCI_SHELL__','1').replace('</head>',`<meta name="sanci-draft-binding" content="${binding}"><meta name="sanci-draft-page-id" content="${p.id}">${forceInheritedMismatch?`<style>#content-canvas [data-node-id="${heading.id}"]{color:#fff!important;text-shadow:0 2px 24px #0005!important}</style>`:''}</head>`);res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream');res.end(data)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,ignoreDefaultArgs:['--hide-scrollbars'],executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox','--disable-features=OverlayScrollbar']});t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))});
 const context=await browser.newContext({viewport:{width:1440,height:900}}),editor=await context.newPage();await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');await editor.locator('.node[data-node-id="'+p.rootId+'"]').waitFor();
 let classicScrollbar=false;
 for(const [width,height] of [[1440,900],[768,1024],[720,580],[390,844]]){
  if(!await editor.locator('#canvasWidth').isVisible())await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill(String(width));await editor.locator('#canvasHeight').fill(String(height));await editor.locator('#applyCanvasWidth').click();
  const device=await editor.locator('.page-canvas').getAttribute('data-device'),previewP=context.waitForEvent('page');await editor.locator('#openPublicParity').click();const preview=await previewP;
  const frame=preview.frameLocator('iframe[data-preview-viewport="'+device+'"]');await frame.locator('#content-canvas [data-node-id="'+heading.id+'"]').waitFor();await editor.waitForFunction(()=>/réteg összevetve|biztonságosan megszakadt/.test(document.querySelector('#publicParityStatus')?.textContent||''));
  // Actual owner PRE06 visual defect: geometry can agree while the default
  // legacy heading's branded white text/shadow defeats an authored dark root.
  for(const [item,expectedColor] of [[heading,width===390?'rgb(170, 34, 68)':'rgb(24, 35, 53)'],[nestedHeading,'rgb(34, 68, 102)'],[explicitHeading,width===390?'rgb(170, 0, 51)':'rgb(24, 35, 53)']]){
   const canvasStyle=await editor.locator('.page-canvas .node[data-node-id="'+item.id+'"]').evaluate(el=>({color:getComputedStyle(el).color,shadow:getComputedStyle(el).textShadow}));
   const publicStyle=await frame.locator('[data-node-id="'+item.id+'"]').evaluate(el=>({color:getComputedStyle(el).color,shadow:getComputedStyle(el).textShadow}));
   assert.equal(canvasStyle.color,expectedColor,`Canvas authored foreground at ${width}`);
   assert.deepEqual(publicStyle,canvasStyle,`actual inherited heading color/shadow parity at ${width}`);
  }
  assert.match(await editor.locator('#publicParityStatus').textContent(),/Nincs mért eltérés/,JSON.stringify({width,height,rows:await editor.locator('#publicParityResults li').allTextContents()}));
  for(const item of [search,nestedSearch]){const n=frame.locator('[data-node-id="'+item.id+'"] .creator-page-search-status');assert.equal(await n.textContent(),'','visitor search starts without authoring instructions');}
  assert.match(await editor.locator('.page-canvas [data-node-id="'+search.id+'"] .creator-page-search-status').textContent(),/A vásznon az előnézet nem indít hálózati kérést/,'ordinary Editor guidance remains');
  const rootMinHeight=await frame.locator('[data-node-id="'+root.id+'"]').evaluate(el=>parseFloat(getComputedStyle(el).minHeight));assert.ok(Math.abs(rootMinHeight-height*.95)<.1);assert.equal(await frame.locator('[data-node-id="'+spaced.id+'"]').evaluate(el=>getComputedStyle(el).whiteSpace),'pre-wrap');
  const viewport=await frame.locator('html').evaluate(el=>({width:el.ownerDocument.defaultView.innerWidth,client:el.clientWidth}));assert.equal(viewport.width,width);if(viewport.width-viewport.client>0)classicScrollbar=true;
  for(const node of [flex,grid])assert.deepEqual(await frame.locator('[data-node-id="'+node.id+'"]').evaluate(el=>({padding:getComputedStyle(el).padding,visualCard:el.classList.contains('visual-card')})),{padding:'0px',visualCard:false});
  if(width===390){const node=frame.locator('[data-node-id="'+heading.id+'"]');const surface=node.locator(':scope > .public-plain-text-clamp');assert.equal(await surface.textContent(),text);const box=await surface.evaluate(el=>({height:el.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(el).lineHeight),outer:el.parentElement.getBoundingClientRect().height,clamp:getComputedStyle(el).webkitLineClamp,scroll:el.scrollHeight}));assert.equal(box.outer,104);assert.equal(box.clamp,'2');assert.ok(box.height<=box.lineHeight*2+1&&box.scroll>box.height,JSON.stringify(box));}
  await preview.close();await editor.locator('#closePublicParity').click();
 }
 // Prove the diagnostic itself now catches an inherited, non-authored
 // heading override rather than reporting geometry-only parity.
 forceInheritedMismatch=true;
 if(!await editor.locator('#canvasWidth').isVisible())await editor.locator('#canvasMode').click();await editor.locator('#canvasWidth').fill('1440');await editor.locator('#canvasHeight').fill('900');await editor.locator('#applyCanvasWidth').click();
 const mismatchPreviewP=context.waitForEvent('page');await editor.locator('#openPublicParity').click();const mismatchPreview=await mismatchPreviewP;
 await mismatchPreview.frameLocator('iframe[data-preview-viewport="desktop"]').locator('[data-node-id="'+heading.id+'"]').waitFor();await editor.waitForFunction(()=>/réteg összevetve/.test(document.querySelector('#publicParityStatus')?.textContent||''));
 assert.ok((await editor.locator('#publicParityResults li').allTextContents()).some(text=>text.includes('szövegszín')&&text.includes('szövegárnyék')),'diagnostics report inherited color and shadow mismatch at identical geometry');
 await mismatchPreview.close();await editor.locator('#closePublicParity').click();
 assert.equal(classicScrollbar,true,'the reproduction includes a real non-overlay viewport scrollbar');assert.deepEqual(writes.filter(([,path])=>path!=='/api/admin/editor/preferences'),[]);
});
