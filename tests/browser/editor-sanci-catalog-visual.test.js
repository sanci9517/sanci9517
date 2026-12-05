import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {instantiateEditorTemplate} from '../../public/editor-v2/core/editor-templates.js';
import {SANCI_BRAND_ROUTES} from '../../public/editor-v2/core/sanci-brand-routes.js';

const publicDir=resolve(import.meta.dirname,'../../public');
const cases=['shop','shop-kapucnis','shop-polo','merch','journal-duo-jelzes'];
const routeFor=key=>SANCI_BRAND_ROUTES.find(r=>r.key===key);
const docs=new Map(cases.map(key=>[key,instantiateEditorTemplate('sanci-native-'+key,{siteId:'site-default',title:key,slug:routeFor(key).slug,bindPublicRoute:true})]));
const caseNode=(key,name)=>Object.values(docs.get(key).pages[docs.get(key).activePageId].nodes).find(n=>n.name===name);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};

test('native SANCI catalog uses real responsive layouts, working filters and image/FAQ controls',async t=>{
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/public/pages'){
      const key=url.searchParams.get('slug')?.replace(/^sanci-route-/,'');
      const doc=docs.get(key);
      if(!doc)return res.writeHead(404).end();
      return json({ok:true,data:{id:doc.activePageId,slug:routeFor(key).slug,title:key,description:'',content:doc.pages[doc.activePageId]}});
    }
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'SANCI'}});
    const route=cases.map(routeFor).find(r=>r.path===url.pathname);
    const path=route?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+path);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');const data=await readFile(file);res.end(route?data.toString('utf8').replace('__SANCI_SHELL__','1').replace('</head>',`<meta name="sanci-page-slug" content="${route.slug}"></head>`):data)}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1366,height:900}}),base='http://127.0.0.1:'+server.address().port;
  page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const node=(key,name)=>page.locator('#content-canvas [data-node-id="'+caseNode(key,name).id+'"]');
  const css=(locator,prop)=>locator.evaluate((el,p)=>getComputedStyle(el)[p],prop);
  const box=locator=>locator.boundingBox();
  const open=async key=>{await page.goto(base+routeFor(key).path);await page.locator('#content-canvas h1').waitFor();await page.locator('body.sanci-native-route').waitFor();await page.evaluate(()=>document.fonts.ready);};
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'whole-document overflow');
  await open('shop');
  const hero=node('shop','Dark Depth · kollekció nyitóblokk'),art=node('shop','Kollekció kampányképe'),copy=node('shop','Shop kampányszöveg'),grid=node('shop','8 termékterv · kártyarács');
  assert.equal(await css(hero,'display'),'grid');assert.ok((await box(art)).x>(await box(copy)).x);
  assert.equal((await css(grid,'gridTemplateColumns')).split(' ').length,4);
  assert.match(await css(page.locator('#content-canvas h1'),'fontFamily'),/Bricolage Grotesque/);
  const card=node('shop','Kapucnis pulóver · kártya'),photo=node('shop','Kapucnis pulóver · képe');
  const cb=await box(card),pb=await box(photo);assert.ok(Math.abs(pb.x-cb.x)<=2,'edge-to-edge card photo');assert.ok(Math.abs(pb.width-pb.height)<=2,'square card photo');
  assert.equal(await card.getByRole('link',{name:'Részletek: Kapucnis pulóver'}).getAttribute('href'),'/shop/kapucnis/');
  await grid.getByRole('button',{name:'Ruházat',exact:true}).click();assert.equal(await grid.locator(':scope > [data-catalog-category]:visible').count(),2);
  await grid.getByRole('button',{name:'Mind',exact:true}).click();await noOverflow();
  await page.setViewportSize({width:900,height:900});await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-catalog-filter="1"]')).gridTemplateColumns.split(' ').length===3);await noOverflow();
  await page.setViewportSize({width:390,height:900});await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-catalog-filter="1"]')).gridTemplateColumns.split(' ').length===2);
  assert.ok((await box(art)).y<(await box(copy)).y,'campaign photo precedes copy on mobile');await noOverflow();
  await open('shop-kapucnis');
  const gallery=node('shop-kapucnis','Pulcsinézetek'),faq=node('shop-kapucnis','Méretezési súgó');
  assert.equal(await css(gallery.locator('img').first(),'aspectRatio'),'1 / 1');
  await gallery.getByRole('combobox',{name:'Kép kiválasztása'}).selectOption('2');
  assert.equal(await gallery.getByRole('combobox',{name:'Kép kiválasztása'}).inputValue(),'2');
  await faq.locator('summary').click();assert.equal(await faq.locator('details').getAttribute('open'),'');await noOverflow();
  await open('shop-polo');await node('shop-polo','Grafit póló · látványterv').locator('img').evaluate(img=>img.decode());await noOverflow();
  await open('merch');const merchGallery=node('merch','Pulcsirészletek'),merchCopy=node('merch','Pulóver · leírás');assert.ok((await box(merchCopy)).y<(await box(merchGallery)).y);assert.equal(await css(merchGallery.locator('img').first(),'aspectRatio'),'16 / 10');await noOverflow();
  await open('journal-duo-jelzes');const prose=node('journal-duo-jelzes','Cikk törzse · kiemelő vonal és szöveg'),deck=node('journal-duo-jelzes','Cikk nyitóblokk');assert.ok((await box(prose)).y>(await box(deck)).y);await noOverflow();
  await page.setViewportSize({width:1366,height:900});
  // Wait for the responsive layout rebuild rather than assuming a synchronous resize.
  await page.waitForFunction(({a,b})=>document.querySelector(`[data-node-id="${b}"]`).getBoundingClientRect().x>document.querySelector(`[data-node-id="${a}"]`).getBoundingClientRect().x,{a:caseNode('journal-duo-jelzes','Cikk nyitóblokk').id,b:caseNode('journal-duo-jelzes','Cikk törzse · kiemelő vonal és szöveg').id});
  await noOverflow();assert.deepEqual(errors,[]);
});
