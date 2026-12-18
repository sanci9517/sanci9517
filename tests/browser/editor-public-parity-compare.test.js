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
 canvasPage.nodes[canvasPage.rootId].style={width:'1440px',height:'900px'};
 const target=createNode('text',{name:'Paritás próba',parentId:canvasPage.rootId,props:{text:'Teszt tartalom'}});
 target.style={position:'relative',left:'0px',top:'0px',width:'120px',height:'48px'};
 canvasPage.nodes[target.id]=target;canvasPage.nodes[canvasPage.rootId].children.push(target.id);
 const publicPage=structuredClone(canvasPage);publicPage.nodes[target.id].style.left='28px';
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
   html=html.replace('</head>',`<meta name="sanci-draft-binding" content="${binding}"><meta name="sanci-draft-page-id" content="${pageId}"></head>`).replace('data-sanci-shell="__SANCI_SHELL__"','data-sanci-shell="0"');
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
 const previewFrame=preview.locator('iframe[data-preview-viewport="desktop"]');await previewFrame.waitFor({state:'attached'});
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
