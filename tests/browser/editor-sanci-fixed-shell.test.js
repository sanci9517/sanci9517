import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {attachPublishedSanciShell} from '../../src/routes/public/sanci-brand.ts';
import {instantiateSanciSiteShell} from '../../public/editor-v2/core/sanci-site-shell.js';
import {SANCI_SITE_SHELL_SLUG,sanciRouteForPath} from '../../public/editor-v2/core/sanci-brand-routes.js';
const publicDir=resolve(import.meta.dirname,'../../public');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.avif':'image/avif'};

test('fixed routes use the shared authored shell without page loading, duplicate providers, or loss of the original main',async t=>{
 const doc=instantiateSanciSiteShell({id:'public-shell',slug:SANCI_SITE_SHELL_SLUG}),model=doc.pages[doc.activePageId];
 const label=Object.values(model.nodes).find(node=>node.metadata?.sanciShellMenuLabel);label.props.text='Szerkesztett menü <biztonságos>';
 const link=Object.values(model.nodes).find(node=>node.type==='link'&&node.props.href==='/kapcsolat/');link.props.text='Egyedi kapcsolat';
 let mode='off',motionPolicy='system';const requests=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname.startsWith('/api/')){
   requests.push(url.pathname+url.search);res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:url.pathname==='/api/public/presentation'?{tokens:{motion:{policy:motionPolicy}}}:url.pathname==='/api/public/schedule'?{items:[]}: {}}));
  }
  const route=sanciRouteForPath(url.pathname);
  if(route){
   const src=await readFile(resolve(publicDir,'_sanci-v3-pages/'+(route.path==='/'?'home':route.path.slice(1,-1))+'.page'),'utf8');
   let html=src;
   if(mode!=='off'){
    const snapshot=structuredClone(model);
    if(mode==='collision')Object.values(snapshot.nodes).find(node=>node.type==='link').accessibility={anchorId:'main'};
    html=attachPublishedSanciShell(src,route,snapshot);assert.ok(html);
    if(mode==='invalid')html=html.replace('"sanciSiteShell":true','"sanciSiteShell":false');
   }
   res.setHeader('content-type','text/html');return res.end(html);
  }
  const file=resolve(publicDir,'.'+url.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',MIME[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser; t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,visitor=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'}),errors=[];
 await visitor.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());visitor.on('pageerror',error=>errors.push(error.message));visitor.setDefaultTimeout(12000);
 const header=visitor.locator('body > header.native-sanci-shell-region'),footer=visitor.locator('body > footer.native-sanci-shell-region');
 await visitor.goto(base+'/shop/');await visitor.waitForLoadState('networkidle');assert.equal(await visitor.locator('header.mast.mast-v3').isVisible(),true);assert.equal(await header.count(),0);assert.equal(await visitor.locator('#sanci-static-shell-snapshot').count(),0);
 const originalTitle=await visitor.title(),originalMain=await visitor.locator('main#main').innerHTML();
 const pageRequestsBefore=requests.filter(path=>path.startsWith('/api/public/pages')).length;
 mode='on';await visitor.reload();await header.waitFor();await footer.waitFor();await visitor.waitForLoadState('networkidle');assert.equal(await visitor.locator('header.mast.mast-v3').isVisible(),false);assert.equal(await visitor.locator('footer.sanci-foot').isVisible(),false);
 assert.equal(await visitor.title(),originalTitle);assert.equal(await visitor.locator('main#main').innerHTML(),originalMain);assert.equal(await visitor.locator('#content-canvas').count(),0);
 assert.equal(await header.locator('summary').textContent(),label.props.text);assert.equal(await header.locator('summary biztonságos').count(),0);
 assert.equal(await header.locator('a[href="/shop/"]:visible').getAttribute('aria-current'),'page');
 assert.ok(await header.locator('a[href="/shop/"]:visible img.creator-link-glyph').count());
 assert.equal(await visitor.locator('[data-native-sanci-shell-region]').count(),2);assert.equal(await footer.getByRole('link',{name:'Kapcsolat'}).isVisible(),true);
 assert.equal(await requests.filter(path=>path.startsWith('/api/public/pages')).length,pageRequestsBefore*2,'same existing provider behavior, no second page loader');
 assert.ok(requests.some(path=>path==='/api/public/presentation'));
 motionPolicy='static';await visitor.emulateMedia({reducedMotion:'no-preference'});await visitor.reload();await header.waitFor();await footer.waitFor();assert.equal(await header.getAttribute('data-creator-motion-policy'),'static');assert.equal(await footer.getAttribute('data-creator-motion-policy'),'static');assert.equal(await visitor.locator('main#main').innerHTML(),originalMain);
 motionPolicy='adaptive';await visitor.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true}));
 await visitor.reload();await header.waitFor();await footer.waitFor();await visitor.waitForLoadState('networkidle');assert.equal(await header.getAttribute('data-creator-motion-policy'),'static');assert.equal(await footer.getAttribute('data-creator-motion-policy'),'static');assert.equal(await visitor.locator('main#main').innerHTML(),originalMain);
 await visitor.setViewportSize({width:390,height:900});await header.locator('summary').waitFor();await header.locator('summary').click();
 assert.equal(await header.locator('details').evaluate(element=>element.open),true);assert.equal(await header.getByRole('link',{name:'Egyedi kapcsolat'}).isVisible(),true);
 const menu=await header.locator('.sanci-shell-menu-content').boundingBox();assert.ok(menu&&menu.x>=-1&&menu.x+menu.width<=391,JSON.stringify(menu));
 await header.locator('summary').press('Escape');assert.equal(await header.locator('details').evaluate(element=>element.open),false);assert.equal(await visitor.locator('[data-native-sanci-shell-region]').count(),2);
 assert.equal(await visitor.locator('body').evaluate(e=>e.scrollWidth),390);
 for(const fallback of ['invalid','collision','off']){mode=fallback;await visitor.reload();await visitor.waitForLoadState('networkidle');assert.equal(await header.count(),0);assert.equal(await footer.count(),0);assert.equal(await visitor.locator('header.mast.mast-v3').isVisible(),true);assert.equal(await visitor.locator('footer.sanci-foot').isVisible(),true);assert.equal(await visitor.locator('main#main').count(),1)}
 mode='on';const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:800}}),noJsPage=await noJs.newPage();await noJsPage.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());await noJsPage.goto(base+'/naplo/');assert.equal(await noJsPage.locator('header.mast.mast-v3').isVisible(),true);assert.equal(await noJsPage.locator('footer.sanci-foot').isVisible(),true);assert.equal(await noJsPage.locator('main#main').count(),1);await noJs.close();
 assert.deepEqual(errors,[]);
});
