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
