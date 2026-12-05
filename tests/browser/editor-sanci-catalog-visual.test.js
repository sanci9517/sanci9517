import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {instantiateEditorTemplate} from '../../public/editor-v2/core/editor-templates.js';
import {createNode} from '../../public/editor-v2/core/schema.js';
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
    const shopDoc=docs.get('shop'),shopId=shopDoc.activePageId;
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:shopId,slug:routeFor('shop').slug,title:'Shop',revision:1,isPublished:true}]});
    if(url.pathname==='/api/admin/editor')return json({ok:true,data:{page:{id:shopId,document:shopDoc,publishedRevisionId:'published'},revisions:[{id:'revision-1',version:1}]}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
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
  const action=card.getByRole('link',{name:'Részletek: Kapucnis pulóver'});
  assert.equal(await action.getAttribute('href'),'/shop/kapucnis/');
  assert.equal(await card.getAttribute('data-stretched-link-surface'),'1');assert.equal(await action.getAttribute('data-stretched-link'),'1');
  assert.equal(await card.getByRole('link').count(),1,'one true native focus target, not a second wrapper link');
  // The actual anchor pseudo-element receives pointer hit-testing above the
  // photo, not only over the visible CTA (no delegated synthetic navigation).
  await photo.scrollIntoViewIfNeeded();
  const hit=await photo.evaluate(el=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,href:document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href')};});
  assert.equal(hit.href,'/shop/kapucnis/');await page.mouse.click(hit.x,hit.y);await page.waitForURL(base+'/shop/kapucnis/');
  await open('shop');await action.focus();await page.keyboard.press('Enter');await page.waitForURL(base+'/shop/kapucnis/');
  await open('shop');
  // Adding a second real interactive child disables the covering hit area,
  // leaving both ordinary links available instead of masking one.
  const original=docs.get('shop'),mixed=structuredClone(original),model=mixed.pages[mixed.activePageId],mixedCard=model.nodes[caseNode('shop','Kapucnis pulóver · kártya').id];
  const added=createNode('link',{name:'Másik hivatkozás',parentId:mixedCard.id,metadata:{contentVersion:1},props:{text:'Másik hivatkozás',href:'/shop/polo/',target:'_self'}});
  model.nodes[added.id]=added;mixedCard.children.push(added.id);docs.set('shop',mixed);
  await open('shop');assert.equal(await card.getAttribute('data-stretched-link-surface'),null);assert.equal(await action.getAttribute('data-stretched-link'),null);
  assert.equal(await card.getByRole('link',{name:'Másik hivatkozás'}).getAttribute('href'),'/shop/polo/');
  await photo.scrollIntoViewIfNeeded();assert.equal(await photo.evaluate(el=>{const r=el.getBoundingClientRect();return !!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a');}),false);
  docs.set('shop',original);await open('shop');
  await grid.getByRole('button',{name:'Ruházat',exact:true}).click();assert.equal(await grid.locator(':scope > [data-catalog-category]:visible').count(),2);
  await grid.getByRole('button',{name:'Mind',exact:true}).click();await noOverflow();
  await page.setViewportSize({width:900,height:900});await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-catalog-filter="1"]')).gridTemplateColumns.split(' ').length===3);await noOverflow();
  await page.setViewportSize({width:390,height:900});await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-catalog-filter="1"]')).gridTemplateColumns.split(' ').length===2);
  assert.ok((await box(art)).y<(await box(copy)).y,'campaign photo precedes copy on mobile');await noOverflow();
  await open('shop-kapucnis');
  const gallery=node('shop-kapucnis','Pulcsinézetek'),faq=node('shop-kapucnis','Méretezési súgó');
  assert.equal(await css(gallery.locator('img').first(),'aspectRatio'),'1 / 1');
  const front=gallery.getByRole('button',{name:'Elöl',exact:true}),back=gallery.getByRole('button',{name:'Hátul',exact:true}),logo=gallery.getByRole('button',{name:'Logó',exact:true});
  assert.equal(await front.getAttribute('aria-current'),'true');await logo.click();assert.equal(await logo.getAttribute('aria-current'),'true');
  await logo.press('ArrowLeft');assert.equal(await back.getAttribute('aria-current'),'true');assert.ok(await back.evaluate(el=>el===document.activeElement));
  await back.press('Home');assert.equal(await front.getAttribute('aria-current'),'true');assert.ok(await front.evaluate(el=>el===document.activeElement));
  await faq.locator('summary').click();assert.equal(await faq.locator('details').getAttribute('open'),'');await noOverflow();
  await open('shop-polo');await node('shop-polo','Grafit póló · látványterv').locator('img').evaluate(img=>img.decode());await noOverflow();
  await open('merch');const merchGallery=node('merch','Pulcsirészletek'),merchCopy=node('merch','Pulóver · leírás');assert.ok((await box(merchCopy)).y<(await box(merchGallery)).y);assert.equal(await css(merchGallery.locator('img').first(),'aspectRatio'),'16 / 10');await noOverflow();
  await open('journal-duo-jelzes');const prose=node('journal-duo-jelzes','Cikk törzse · kiemelő vonal és szöveg'),deck=node('journal-duo-jelzes','Cikk nyitóblokk');assert.ok((await box(prose)).y>(await box(deck)).y);await noOverflow();
  await page.setViewportSize({width:1366,height:900});
  // Wait for the responsive layout rebuild rather than assuming a synchronous resize.
  await page.waitForFunction(({a,b})=>document.querySelector(`[data-node-id="${b}"]`).getBoundingClientRect().x>document.querySelector(`[data-node-id="${a}"]`).getBoundingClientRect().x,{a:caseNode('journal-duo-jelzes','Cikk nyitóblokk').id,b:caseNode('journal-duo-jelzes','Cikk törzse · kiemelő vonal és szöveg').id});
  await noOverflow();
  // The same Page Model must not render a stretched overlay in Editor Canvas.
  // Select media, title and CTA independently from their ordinary visible surfaces.
  const editor=await browser.newPage({viewport:{width:1366,height:900}});editor.setDefaultTimeout(15000);editor.on('pageerror',e=>errors.push(e.message));
  await editor.goto(base+'/editor-v2/index.html');
  const editorNode=name=>editor.locator('#canvas .node[data-node-id="'+caseNode('shop',name).id+'"]');
  await editorNode('Kapucnis pulóver · képe').waitFor();
  assert.equal(await editor.locator('#canvas [data-stretched-link],[data-stretched-link-surface]').count(),0);
  for(const [name,target] of [['Kapucnis pulóver · képe','img'],['Kapucnis pulóver · terméknév','.plain-text-content-surface'],['Részletek: Kapucnis pulóver','.plain-text-content-surface']]){
    const layer=editorNode(name);await layer.locator(target).click();await editor.locator('#canvas .node.selected[data-node-id="'+caseNode('shop',name).id+'"]').waitFor();assert.ok(await layer.evaluate(el=>el.classList.contains('selected')),`${name} independently selectable`);
  }
  if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').nth(1).click();
  assert.ok(await editor.getByLabel('A teljes kártyafelület hivatkozásként',{exact:true}).isChecked());
  assert.deepEqual(errors,[]);
});
