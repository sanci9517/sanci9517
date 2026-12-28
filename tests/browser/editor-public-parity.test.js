import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {instantiateEditorTemplate} from '../../public/editor-v2/core/editor-templates.js';
import {validatePageForPublication} from '../../public/editor-v2/core/authored-content.js';
import {assertValidEditorDocument} from '../../public/editor-v2/core/validation.js';
const publicDir=resolve(import.meta.dirname,'../../public');
test('native Shop category filter authoring, Save/Publish separation, responsive visitor filtering',async t=>{
 const doc=instantiateEditorTemplate('sanci-native-shop',{siteId:'site-default',title:'Shop teszt',slug:'shop-test'});
 const id=doc.activePageId,model=doc.pages[id],filter=Object.values(model.nodes).find(n=>n.props.filterEnabled),card=model.nodes[filter.children[0]];
 assert.equal(filter.children.length,8);assert.ok(card.props.filterCategory);
 let draft=structuredClone(doc),published=structuredClone(doc),revision=1;const writes=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id,slug:'shop-test',title:'Shop teszt',revision,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
   let raw='';for await(const chunk of req)raw+=chunk;
   const body=JSON.parse(raw);writes.push(body);assertValidEditorDocument(body.document);validatePageForPublication(body.document.pages[id]);
   draft=structuredClone(body.document);revision++;if(body.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId:id,version:revision,revisionId:'revision-'+revision,published:Boolean(body.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id,slug:'shop-test',title:'Shop teszt',description:'',content:published.pages[id]}});
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
  if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Teszt'}});
  const path=url.pathname==='/p/shop-test'?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+path);
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 t.after(async()=>{await new Promise(done=>server.close(done))});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 t.after(async()=>{await browser.close()});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),visitor=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 for(const page of [editor,visitor]){page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))}
 await editor.goto(base+'/editor-v2/index.html');await editor.locator('#canvas .node[data-node-id="'+filter.id+'"]').waitFor();
 const canvas=editor.locator('#canvas .node[data-node-id="'+filter.id+'"]');
 assert.equal(await canvas.locator(':scope > [data-catalog-category]').count(),8);
 assert.equal(await canvas.locator('[data-catalog-filter-hidden]').count(),0);
 await editor.locator('.rail-btn[data-tab="layers"]').click();
 await editor.locator('#layersTree .layer-row[data-node-id="'+card.id+'"]').click();
 if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').nth(1).click();
 const category=editor.getByLabel('Kategória a szülő szűrőjében',{exact:true});
 await category.fill('Új kategória');await category.press('Tab');
 await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('Nem mentett'));
 assert.equal(writes.length,0);
 await visitor.goto(base+'/p/shop-test');
 const live=visitor.locator('#content-canvas [data-node-id="'+filter.id+'"]');
 await live.getByRole('button',{name:'Ruházat',exact:true}).click();
 assert.equal(await live.locator(':scope > [data-catalog-category]:visible').count(),2);
 assert.equal(await live.getByRole('button',{name:'Ruházat',exact:true}).getAttribute('aria-pressed'),'true');
 await visitor.setViewportSize({width:390,height:900});
 await live.getByRole('button',{name:'Ruházat',exact:true}).waitFor();
 assert.equal(await live.locator(':scope > [data-catalog-category]:visible').count(),2);
 await live.getByRole('button',{name:'Mind',exact:true}).click();
 assert.equal(await live.locator(':scope > [data-catalog-category]:visible').count(),8);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 assert.equal(writes.length,1);assert.equal(writes[0].publish,false);assert.equal(draft.pages[id].nodes[card.id].props.filterCategory,'Új kategória');
 await visitor.reload();await live.getByRole('button',{name:'Mind',exact:true}).waitFor();assert.equal(await live.getByRole('button',{name:'Új kategória',exact:true}).count(),0);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
 assert.equal(writes.length,2);assert.equal(writes[1].publish,true);
 await visitor.reload();await live.getByRole('button',{name:'Új kategória',exact:true}).click();
 assert.equal(await live.locator(':scope > [data-catalog-category]:visible').count(),1);
 assert.deepEqual(errors,[]);
});

test('actual public page entry recovers once from 503, distinguishes 404 and offers reload after module or network failure',async t=>{
 const doc=instantiateEditorTemplate('sanci-native-shop',{siteId:'site-default',title:'Helyreállt oldal',slug:'recovery-test'});
 const id=doc.activePageId,model=doc.pages[id];
 let mode='recover',calls=0,presentationCalls=0;
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
  if(path==='/api/public/pages'){
   calls++;
   if(mode==='missing')return json(404,{ok:false});
   if(mode==='fail'||mode==='recover'&&calls===1)return json(503,{ok:false});
   return json(200,{ok:true,data:{id,slug:'recovery-test',title:'Helyreállt oldal',description:'',content:model}});
  }
  if(path==='/api/public/presentation'){presentationCalls++;return json(503,{ok:false})}
  if(path.startsWith('/api/'))return json(200,{ok:true,data:{items:[],tokens:{}}});
  if(mode==='module'&&path==='/assets/page-hydration.js')return res.writeHead(503).end();
  const file=resolve(publicDir,'.'+(path==='/p/recovery-test'?'/visual-page.html':path));
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const base='http://127.0.0.1:'+server.address().port,page=await browser.newPage();
 await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const url=base+'/p/recovery-test',retry=page.getByRole('button',{name:'Újrapróbálás',exact:true});
 await page.goto(url);await page.locator('#content-canvas [data-node-id]').first().waitFor();
 await page.waitForFunction(()=>document.documentElement.dataset.pageRendererStarted==='1');
 assert.equal(calls,2);await page.waitForFunction(()=>document.querySelector('#content-canvas [data-catalog-filter]')||document.querySelector('#content-canvas .creator-catalog-filter')||document.querySelector('#content-canvas button'));
 assert.equal(await retry.count(),0);
 mode='missing';calls=0;await page.reload();await page.getByRole('heading',{name:'404',exact:true}).waitFor();assert.equal(calls,1);assert.equal(await retry.count(),0);
 mode='fail';calls=0;await page.reload();await retry.waitFor();assert.equal(calls,2);assert.equal(await page.getByRole('heading',{name:'404',exact:true}).count(),0);
 mode='ok';await retry.click();await page.locator('#content-canvas [data-node-id]').first().waitFor();
 mode='module';const fresh=await browser.newPage();await fresh.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());await fresh.goto(url);
 await fresh.getByRole('button',{name:'Újrapróbálás',exact:true}).waitFor();assert.equal(await fresh.getByRole('heading',{name:'404',exact:true}).count(),0);
 assert.ok(presentationCalls>=2);
});

test('canonical first paint is silent, loads public page and tokens concurrently, and keeps terminal recovery usable',async t=>{
 const doc=instantiateEditorTemplate('sanci-native-shop',{siteId:'site-default',title:'Shop',slug:'sanci-route-shop',bindPublicRoute:true});
 const shell=instantiateEditorTemplate('sanci-native-site-shell',{siteId:'site-default',title:'Keret',slug:'sanci-site-shell',bindPublicRoute:true});
 const html=(await readFile(resolve(publicDir,'visual-page.html'),'utf8')).replace('__SANCI_SHELL__','1').replace('</head>','<meta name="sanci-page-slug" content="sanci-route-shop"></head>');
 const payload={ok:true,data:{id:doc.activePageId,slug:'sanci-route-shop',title:'Shop',description:'',content:doc.pages[doc.activePageId],siteShell:shell.pages[shell.activePageId]}};
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/shop/'){res.setHeader('content-type','text/html');return res.end(html);}
  if(path.startsWith('/api/')){res.setHeader('content-type','application/json');return res.end(JSON.stringify(path==='/api/public/pages'?payload:{ok:true,data:{tokens:{},items:[]}}));}
  const file=resolve(publicDir,'.'+path);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser; t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port;
 const denyExternal=route=>new URL(route.request().url()).origin===base?route.continue():route.abort();
 const requested=async(promise,label)=>{let timer;try{await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' request did not start')),15000)})])}finally{clearTimeout(timer)}};
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'}),page=await context.newPage();
  await page.route('**/*',denyExternal);
  let resolvePage,resolveTokens,gotPage,gotTokens;
  const pagesGate=new Promise(r=>resolvePage=r),tokensGate=new Promise(r=>resolveTokens=r),pageRequested=new Promise(r=>gotPage=r),tokensRequested=new Promise(r=>gotTokens=r);
  await page.route('**/api/public/pages?*',async route=>{gotPage();await pagesGate;await route.continue()});
  await page.route('**/api/public/presentation',async route=>{gotTokens();await tokensGate;await route.continue()});
  await page.goto(base+'/shop/',{waitUntil:'domcontentloaded'});
  await requested(pageRequested,"page");
  await requested(tokensRequested,"presentation started before page response");
  const cover=page.locator('#public-page-loading');
  await cover.waitFor();
  assert.equal(await page.locator('#public-page-loading-retry').isVisible(),false);
  assert.equal(await page.locator('#public-page-loading .loading-hint').isVisible(),false);
  assert.equal(await page.locator('#public-page-loading .loading-mark').isVisible(),false);
  const status=page.locator('#public-page-loading-message');
  assert.equal(await status.getAttribute('aria-live'),'polite');
  assert.equal(await status.textContent(),'','pending navigation has no redundant loading announcement');
  assert.match(await status.evaluate(el=>getComputedStyle(el).clipPath),/inset\(50%\)/);
  assert.equal((await status.boundingBox()).width,1);
  assert.equal(await page.locator('header.site-header').isVisible(),false);
  assert.equal(await page.locator('footer.public-footer').isVisible(),false);
  assert.equal(await page.locator('#content-canvas').isVisible(),false);
  assert.ok(await cover.evaluate(el=>document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#public-page-loading')===el));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  resolvePage();
  assert.equal(await page.locator('header.site-header').isVisible(),false);
  assert.equal(await page.locator('#content-canvas').isVisible(),false);
  assert.equal(await cover.isVisible(),true);
  assert.equal(await page.locator('#public-page-loading-retry').isVisible(),false);
  resolveTokens();
  await page.locator('body[data-page-hydration="ready"]').waitFor();
  await page.locator('[data-native-sanci-shell-region="header"]').waitFor();
  await page.locator('#content-canvas h1').waitFor();
  assert.equal(await cover.isVisible(),false);
  assert.equal(await page.locator('header.site-header').isVisible(),false);
  assert.equal(await page.locator('footer.public-footer').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await context.close();
 }
 const failed=await browser.newPage({viewport:{width:390,height:844}});await failed.route('**/*',denyExternal);
 await failed.route('**/assets/page-renderer.js?*',route=>route.abort());
 await failed.goto(base+'/shop/');
 await failed.locator('body[data-page-hydration="failed"]').waitFor();
 assert.match(await failed.locator('#public-page-loading-message').innerText(),/nem sikerült/);
 assert.equal(await failed.locator('#public-page-loading-retry').isVisible(),true);
 assert.equal(await failed.locator('header.site-header').isVisible(),false);
 await failed.close();
 const notFound=await browser.newPage();await notFound.route('**/*',denyExternal);
 await notFound.route('**/api/public/pages?*',route=>route.fulfill({status:404,contentType:'application/json',body:'{"ok":false}'}));
 await notFound.goto(base+'/shop/');
 await notFound.locator('body[data-page-hydration="failed"]').waitFor();
 assert.match(await notFound.locator('#public-page-loading-message').innerText(),/nem létezik/);
 assert.equal(await notFound.locator('#public-page-loading-retry').isVisible(),false);
 assert.equal(await notFound.locator('header.site-header').isVisible(),false);
 await notFound.close();
 // An embedded stale preview must retain its binding-specific recovery and
 // must not request draft presentation data before the page binding succeeds.
 const stale=await browser.newPage();await stale.route('**/*',denyExternal);
 let previewPresentationCalls=0;
 await stale.route('**/api/public/presentation?*',route=>{previewPresentationCalls++;return route.continue()});
 await stale.route('**/api/public/pages?*',route=>route.fulfill({status:409,contentType:'application/json',body:'{"ok":false}'}));
 await stale.goto(base+'/shop/?preview=1&embed=1');
 await stale.locator('body[data-page-hydration="failed"]').waitFor();
 assert.match(await stale.locator('#public-page-loading-message').innerText(),/piszkozat időközben megváltozott/);
 assert.equal(await stale.locator('#public-page-loading-retry').isVisible(),false);
 assert.equal(previewPresentationCalls,0);
 await stale.close();
 // A started renderer whose page request stalls still surfaces a usable retry
 // screen; it must never leave the visitor with an indefinite blackout.
 const stalled=await browser.newPage({viewport:{width:390,height:844}});
 await stalled.route('**/*',denyExternal);
 let release;const stall=new Promise(r=>release=r);
 await stalled.route('**/api/public/pages?*',async route=>{await stall;await route.continue().catch(()=>{});});
 await stalled.clock.install();
 await stalled.goto(base+'/shop/',{waitUntil:'domcontentloaded'});
 await stalled.waitForFunction(()=>document.documentElement.dataset.pageRendererStarted==='1');
 await stalled.clock.fastForward(21000);
 await stalled.locator('body[data-page-hydration="failed"]').waitFor();
 assert.match(await stalled.locator('#public-page-loading-message').innerText(),/nem sikerült|túl sokáig tart/);
 assert.equal(await stalled.locator('#public-page-loading-retry').isVisible(),true);
 assert.equal(await stalled.locator('header.site-header').isVisible(),false);
 release();await stalled.close();
 const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}}),staticPage=await noJs.newPage();
 await staticPage.route('**/*',denyExternal);await staticPage.goto(base+'/shop/');
 assert.equal(await staticPage.getByText('Az oldal megjelenítéséhez engedélyezd a JavaScriptet, majd töltsd újra.').isVisible(),true);
 assert.equal(await staticPage.locator('#public-page-loading-retry').isVisible(),true);
 assert.equal(await staticPage.locator('header.site-header').isVisible(),false);
 await noJs.close();
});
