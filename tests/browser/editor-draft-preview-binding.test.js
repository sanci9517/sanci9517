import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import worker from '../../src/index.ts';
import { hashSessionToken } from '../../src/core/auth/session.ts';
import {parseCreatorPreview} from '../../src/routes/auth/creator-editor.ts';

const publicRoot=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const pageId='preview-fixture';
const privateAssets=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=','base64');
const doc=(text,revision)=>{
 const items=revision>=3?privateAssets.map((assetId,index)=>({assetId,alt:index?'B dia':'A dia',caption:index?'B dia':'A dia'})):[{src:'/assets/sanci-v3/glyphs/book.svg',alt:'Publikus A dia'},{src:'/assets/sanci-v3/glyphs/game.svg',alt:'Publikus B dia'}];
 const nodes={root:{id:'root',type:'root',children:['text','gallery','carousel'],props:{}},text:{id:'text',type:'text',parentId:'root',children:[],responsive:{desktop:{margin:'2px'},tablet:{margin:'8px'},mobile:{margin:'16px'}},props:{text}},gallery:{id:'gallery',type:'gallery',parentId:'root',children:[],props:{items,lightboxMode:'thumbnails'},metadata:{contentVersion:1}},carousel:{id:'carousel',type:'carousel',parentId:'root',children:[],props:{items,lightboxMode:'arrows'},metadata:{contentVersion:1}}};
 return JSON.stringify({type:'sanci-page-document',schemaVersion:1,activePageId:pageId,revision,pages:{[pageId]:{id:pageId,rootId:'root',revision,nodes}}});
};
async function fixture(t){
 const db=new DatabaseSync(':memory:');
 db.exec(`
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES ('site-default','Sanci9517','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES ('127.0.0.1','site-default','verified','2026-10-17');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES ('editor','editor@example.test','Editor','editor',1);
 CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES ('editor','site-default','editor','active');
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,
 content_json TEXT,published_content_json TEXT,is_published INTEGER,published_slug TEXT,
 published_title TEXT,published_description TEXT,sort_order INTEGER,updated_at TEXT,published_at TEXT,archived_at TEXT);
 CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT);
 CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT,object_key TEXT,original_name TEXT,mime_type TEXT,size_bytes INTEGER,alt_text TEXT,source_url TEXT,license TEXT,rights_holder TEXT,caption TEXT,rights_expires_on TEXT,rights_consent_status TEXT,font_weight INTEGER,font_style TEXT,created_at TEXT,archived_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT);
 CREATE TABLE site_settings(key TEXT,value_json TEXT);
 `);
 for(const id of privateAssets)db.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,created_at) VALUES (?,?,?,?,?,?,?)').run(id,'site-default',id,'synthetic.png','image/png',pixel.length,'2026-10-17');
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('test-editor'),'editor','2999-01-01');
 db.prepare('INSERT INTO pages VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?,?,NULL)').run(pageId,'site-default','draft-fixture','Saved draft','',''+doc('Draft v3',3),doc('Published only',2),1,'published-fixture','Published page','','2026-10-17','2026-10-17');
 const mutate=(revision)=>db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(doc('Draft v'+revision,revision),pageId);
 const env={SITE_HOST_BINDINGS:JSON.stringify({'127.0.0.1':'site-default'}),SITE_MEMBERSHIP_ENFORCEMENT:'enabled',
   MEDIA:{async get(key){return privateAssets.includes(key)?{body:pixel}:null}},
   DB:{prepare(sql){const stmt=db.prepare(sql.replace(/\?\d+/g,'?'));let args=[];return{bind(...values){args=values;return this},async first(){return stmt.get(...args)??null},async all(){return {results:stmt.all(...args)}}}}},
   ASSETS:{async fetch(request){const path=resolve(publicRoot,'.'+decodeURIComponent(new URL(request.url).pathname));try{if(!path.startsWith(publicRoot+sep)||!(await stat(path)).isFile())throw Error('not found');return new Response(await readFile(path),{headers:{'Content-Type':mime[extname(path)]||'application/octet-stream'}})}catch{return new Response('Not found',{status:404})}}}
 };
 const requests=[];let race=false;
 const server=createServer(async(req,res)=>{try{
   const url=new URL(req.url,'http://127.0.0.1:'+server.address().port),headers=new Headers();
   for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value);
   // Site shell auxiliary readers use inert, local fixtures; pages and draft
   // shells are always routed by the actual Worker and current SQLite state.
   let response;
   if(['/api/public/presentation','/api/public/navigation','/api/public/site-settings'].includes(url.pathname)){
      response=Response.json({ok:true,data:{}});
   }else{
      if(url.pathname==='/api/public/pages'&&url.searchParams.get('preview')==='1'&&race){race=false;mutate(5);}
      response=await worker.fetch(new Request(url,{method:req.method,headers}),env,{});
   }
   requests.push({method:req.method,url,status:response.status});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(cause){res.statusCode=500;res.end(String(cause));}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.closeAllConnections();server.close();db.close()});
 return {base:'http://127.0.0.1:'+server.address().port,requests,db,mutate,race:()=>{race=true}};
}

test('Creator preview accepts exact device height preferences only with its normal scoped preview grammar',()=>{
 const base='preview=1&pageId=preview-fixture&compare=1&desktopWidth=1920&desktopHeight=1080&tabletWidth=834&tabletHeight=1194&mobileWidth=430&mobileHeight=932';
 assert.ok(parseCreatorPreview(new URLSearchParams(base)));
 for(const extra of ['&mobileHeight=900','&forgedHeight=932','&height=8e2'])assert.equal(parseCreatorPreview(new URLSearchParams(base+extra)),null);
 assert.equal(parseCreatorPreview(new URLSearchParams(base.replace('mobileHeight=932','mobileHeight=0x932'))),null);
});

test('real Worker preview binds toolbar, viewport iframe and JSON; stale and anonymous requests fail closed',async t=>{
 const {base,requests,mutate,race}=await fixture(t);
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await context.addCookies([{name:'sanci9517_session',value:'test-editor',url:base}]);
 const tab=await context.newPage();
 const clean=base+'/p/draft-fixture?preview=1&pageId='+pageId;
 const response=await tab.goto(clean);
 assert.equal(response.status(),200);
 assert.equal(response.headers()['referrer-policy'],'no-referrer');
 const iframe=tab.frameLocator('.preview-viewport');
 await iframe.getByText('Draft v3',{exact:true}).waitFor();
 // The actual bound preview contains draft-only media. It must open the
 // same private asset in the native lightbox without publishing any bytes.
 const gallery=iframe.locator('[data-node-id="gallery"]'),galleryOpener=gallery.getByRole('button',{name:'Kép nagyítása: A dia'});
 assert.equal(await galleryOpener.getAttribute('data-lightbox-src'),'/api/admin/media?id='+privateAssets[0]);
 await galleryOpener.click();const lightbox=iframe.getByRole('dialog',{name:'Kép előnézete'});await lightbox.waitFor({timeout:5000});
 assert.equal(await lightbox.locator('img.creator-lightbox-image').getAttribute('src'),'/api/admin/media?id='+privateAssets[0]);
 await lightbox.locator('img.creator-lightbox-image').evaluate(img=>img.decode());assert.ok(await lightbox.locator('img.creator-lightbox-image').evaluate(img=>img.naturalWidth>0));
 await lightbox.getByRole('button',{name:'Következő kép'}).click();assert.equal(await lightbox.locator('img.creator-lightbox-image').getAttribute('src'),'/api/admin/media?id='+privateAssets[1]);
 await lightbox.getByRole('button',{name:'Bezárás',exact:true}).click();await lightbox.waitFor({state:'detached'});assert.equal(await galleryOpener.evaluate(el=>el.ownerDocument.activeElement===el),true);
 const carouselOpener=iframe.locator('[data-node-id="carousel"]').getByRole('button',{name:'Kép nagyítása: A dia'});await carouselOpener.focus();await carouselOpener.press('Enter');await lightbox.waitFor();await lightbox.getByRole('button',{name:'Bezárás',exact:true}).press('Escape');await lightbox.waitFor({state:'detached'});assert.equal(await carouselOpener.evaluate(el=>el.ownerDocument.activeElement===el),true);
 const binding=new URL(tab.url()).searchParams.get('binding');
 assert.match(binding,/^[a-f0-9]{64}$/);
 assert.equal(await tab.locator('meta[name="sanci-draft-binding"]').getAttribute('content'),binding);
 const embedded=new URL(await tab.locator('.preview-viewport').getAttribute('src'));
 assert.equal(embedded.searchParams.get('binding'),binding);
 assert.equal(embedded.searchParams.get('pageId'),pageId);
 assert.ok(requests.some(r=>r.url.pathname==='/api/public/pages'&&r.url.searchParams.get('binding')===binding&&r.url.searchParams.get('pageId')===pageId&&r.status===200));


 // An explicit bounded diagnostic observes only the authenticated saved viewport.
 const performanceButton=tab.locator('#previewPerformance'),performanceStatus=tab.locator('#previewPerformanceStatus');
 assert.equal(await performanceButton.isEnabled(),true);
 const perfModules=()=>requests.filter(r=>r.url.pathname==='/editor-v2/core/preview-performance.js').length;
 assert.equal(perfModules(),0,'performance observer module is lazy and never loaded before explicit click');
 const writesBeforeSample=requests.filter(r=>['POST','PUT','PATCH','DELETE'].includes(r.method)).length;
 await performanceButton.click();
 assert.match(await performanceStatus.textContent(),/3 másodperces minta/);
 // Test-only real child frame activity; no production requests.
 await tab.locator('.preview-viewport').evaluate(el=>{const w=el.contentWindow,d=el.contentDocument;
  w.setTimeout(()=>{const shift=d.createElement('div');shift.style.height='100px';d.getElementById('content-canvas').prepend(shift);
   const start=w.performance.now();while(w.performance.now()-start<70){}},850);
 });
 await performanceStatus.filter({hasText:/rAF \d+\/s/}).waitFor();
 const sample=await performanceStatus.textContent();assert.match(sample,/Helyi minta, nem renderelt FPS és nem teljes oldalas CLS/);
 assert.match(sample,/1280|1440/);
 const supported=await tab.locator('.preview-viewport').evaluate(el=>el.contentWindow.PerformanceObserver?.supportedEntryTypes||[]);
 if(supported.includes('longtask'))assert.match(sample,/hosszú feladatok: [1-9]\d* db/);
 else assert.match(sample,/hosszú feladatok: nem támogatott/);
 if(supported.includes('layout-shift'))assert.match(sample,/eltolódás összege: (?:0\.\d*[1-9]\d*|[1-9]\d*(?:\.\d+)?)/);
 else assert.match(sample,/eltolódás összege: nem támogatott/);
 assert.equal(requests.filter(r=>['POST','PUT','PATCH','DELETE'].includes(r.method)).length,writesBeforeSample);
 assert.equal(perfModules(),1,'one local lazy module, no additional diagnostic API');
 await performanceButton.click();await performanceStatus.filter({hasText:/folyamatban/}).waitFor();
 await performanceButton.click();assert.match(await performanceStatus.textContent(),/megszakadt/);
 await performanceButton.click();await tab.locator('#previewPreset').selectOption('compact-phone');
 await iframe.getByText('Draft v3',{exact:true}).waitFor();await tab.waitForTimeout(100);
 assert.equal(await performanceStatus.textContent(),'','changing viewport cancels and clears the old sample');
  // Device presets and height are actual iframe dimensions, not emulated CSS.
 await tab.locator('#previewPreset').selectOption('compact-phone');
 await iframe.getByText('Draft v3',{exact:true}).waitFor();
 assert.deepEqual(await tab.locator('.preview-viewport').evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width:320,height:568});
 await tab.locator('#previewRotate').click();
 await iframe.getByText('Draft v3',{exact:true}).waitFor();
 assert.deepEqual(await tab.locator('.preview-viewport').evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width:568,height:320});
 assert.equal(new URL(tab.url()).searchParams.get('binding'),binding);
 await tab.locator('#previewCompare').click();
 assert.equal(await tab.locator('#previewCompare').getAttribute('aria-pressed'),'true');
 assert.equal(await performanceButton.isDisabled(),true);
 assert.equal(await tab.locator('.preview-viewport').count(),3);
 const writesBeforeComparison=requests.filter(request=>['POST','PUT','PATCH','DELETE'].includes(request.method)).length;
 for(const [device,width,height,marginTop] of [['desktop',1440,900,'2px'],['tablet',768,1024,'8px'],['mobile',568,320,'16px']]){
  const selector='iframe[data-preview-viewport="'+device+'"]',frame=tab.frameLocator(selector);
  await frame.getByText('Draft v3',{exact:true}).waitFor();
  assert.equal(await frame.locator('[data-node-id="text"]').evaluate(el=>getComputedStyle(el).marginTop),marginTop,device+' comparison renders its own responsive Page Model value');
  const url=new URL(await tab.locator(selector).getAttribute('src'));
  assert.equal(url.searchParams.get('binding'),binding);assert.equal(url.searchParams.get('pageId'),pageId);
  assert.deepEqual(await tab.locator(selector).evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width,height});
 }
 assert.equal(requests.filter(request=>['POST','PUT','PATCH','DELETE'].includes(request.method)).length,writesBeforeComparison,
  'opening three viewport previews is read-only and cannot save or publish');
 assert.equal(requests.filter(request=>request.url.pathname==='/api/public/pages'&&request.method==='GET').length>0,true,
  'all preview documents are loaded through the existing guarded draft read route');
 await tab.locator('#previewCompare').click();
 await iframe.getByText('Draft v3',{exact:true}).waitFor();
 assert.equal(await tab.locator('.preview-viewport').count(),1);
 assert.equal(await tab.locator('#previewCompare').getAttribute('aria-pressed'),'false');
 // The Editor shortcut passes only view preferences; the Worker supplies the binding.
 await tab.goto(clean+'&compare=1&desktopWidth=1920&desktopHeight=1080&tabletWidth=834&tabletHeight=1194&mobileWidth=430&mobileHeight=932&device=mobile');
 for(const [device,width,height] of [['desktop',1920,1080],['tablet',834,1194],['mobile',430,932]]){
  const selector='iframe[data-preview-viewport="'+device+'"]';await tab.frameLocator(selector).getByText('Draft v3',{exact:true}).waitFor();
  assert.deepEqual(await tab.locator(selector).evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width,height},device+' retains the exact Editor device dimensions');
  const embeddedParams=new URL(await tab.locator(selector).getAttribute('src')).searchParams;assert.equal(embeddedParams.get('binding'),binding);
  for(const key of ['desktopHeight','tabletHeight','mobileHeight'])assert.equal(embeddedParams.has(key),false,'outer preferences do not reach the bound embedded frame');
 }
 const rememberedSizes=[['desktop',1920,1080],['tablet',834,1194],['mobile',430,932]];
 const checkRememberedUrl=(expectedCompare)=>{const u=new URL(tab.url());assert.equal(u.searchParams.get('binding'),binding);assert.equal(u.searchParams.get('compare'),expectedCompare?'1':null);for(const [device,w,h] of rememberedSizes){assert.equal(u.searchParams.get(device+'Width'),String(w));assert.equal(u.searchParams.get(device+'Height'),String(h))}};
 const checkFrames=async()=>{for(const [device,w,h] of rememberedSizes){const selector='iframe[data-preview-viewport="'+device+'"]';await tab.frameLocator(selector).getByText('Draft v3',{exact:true}).waitFor();assert.deepEqual(await tab.locator(selector).evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width:w,height:h});const label={desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'}[device];await tab.locator('[data-preview-authored-scope="'+device+'"]').filter({hasText:'Stílus: '+label}).waitFor()}};
 const beforeReloadWrites=requests.filter(r=>['POST','PUT','PATCH','DELETE'].includes(r.method)).length;
 checkRememberedUrl(true);await tab.reload();await checkFrames();assert.equal(await tab.locator('#previewCompare').getAttribute('aria-pressed'),'true');checkRememberedUrl(true);
 await tab.getByRole('button',{name:'Tablet megnyitása teljes méretben'}).click();await iframe.getByText('Draft v3',{exact:true}).waitFor();checkRememberedUrl(false);
 await tab.reload();await iframe.getByText('Draft v3',{exact:true}).waitFor();assert.deepEqual(await tab.locator('iframe.preview-viewport').evaluate(el=>({width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight})),{width:834,height:1194});checkRememberedUrl(false);await tab.locator('#previewCompareStatus').filter({hasText:'Stílus: Tablet'}).waitFor();
 await tab.locator('#previewCompare').click();await checkFrames();checkRememberedUrl(true);
 assert.equal(requests.filter(r=>['POST','PUT','PATCH','DELETE'].includes(r.method)).length,beforeReloadWrites,'reload and device switching remain read-only');
 await tab.locator('#previewCompare').click();await iframe.getByText('Draft v3',{exact:true}).waitFor();
 // After a saved revision changes, a new comparison cannot load the newer
 // draft under the old toolbar's bound snapshot.
 mutate(4);
 await tab.locator('#previewCompare').click();
 for(const device of ['desktop','tablet','mobile']){
  await tab.frameLocator('iframe[data-preview-viewport="'+device+'"]').getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();
  assert.equal(await tab.locator('[data-preview-authored-scope="'+device+'"]').textContent(),'Stílus: —','failed bound frame never reports a stale scope');
 }
 await tab.locator('#previewCompare').click();
 await iframe.getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();
 await performanceButton.click();await performanceStatus.filter({hasText:/nem mérhető/}).waitFor();
 const jsonBefore=requests.filter(r=>r.url.pathname==='/api/public/pages').length;
 await tab.locator('[data-preview-device="mobile"]').click();
 await iframe.getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();
 assert.equal(new URL(tab.url()).searchParams.get('binding'),binding);
 assert.equal(await iframe.locator('script').count(),0);
 assert.equal(requests.filter(r=>r.url.pathname==='/api/public/pages').length,jsonBefore);
 assert.ok(requests.some(r=>r.url.searchParams.get('embed')==='1'&&r.url.searchParams.get('device')==='mobile'&&r.status===409));
 const staleReload=await tab.reload();assert.equal(staleReload.status(),409,'refresh must never replace a stale bound draft with the latest document');await tab.getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();assert.equal(await tab.locator('iframe.preview-viewport').count(),0);

 await tab.goto(clean);
 await iframe.getByText('Draft v4',{exact:true}).waitFor();
 const newBinding=new URL(tab.url()).searchParams.get('binding');
 assert.notEqual(newBinding,binding);
 // The HTML can be valid, then the saved row changes before its renderer
 // reads JSON. The bound API must refuse that new document as well.
 race();
 await tab.locator('[data-preview-device="tablet"]').click();
 await iframe.locator('#public-page-loading-message').filter({hasText:/A piszkozat időközben megváltozott/}).waitFor({state:'visible'});
 assert.equal(await iframe.locator('#public-page-loading-retry').isVisible(),false,'a stale binding refuses a blind retry');
 assert.ok(requests.some(r=>r.url.pathname==='/api/public/pages'&&r.url.searchParams.get('binding')===newBinding&&r.status===409));
 assert.equal(await iframe.getByText('Draft v5',{exact:true}).count(),0);

 const guest=await browser.newContext();await guest.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const publicTab=await guest.newPage();
 const forbidden=await publicTab.goto(clean+'&binding='+newBinding);
 assert.equal(forbidden.status(),401);
 assert.equal(await publicTab.locator('script').count(),0);
 assert.equal(await publicTab.locator('meta[name="sanci-draft-binding"]').count(),0);
 const moduleBeforePublic=perfModules();
 await publicTab.goto(base+'/p/published-fixture');
 await publicTab.getByText('Published only',{exact:true}).waitFor();
 assert.equal(await publicTab.getByText(/Draft v[345]/).count(),0);assert.equal(await publicTab.locator('#previewPerformance').count(),0);assert.equal(perfModules(),moduleBeforePublic,'public visitor never loads the diagnostic module');
 assert.equal(await publicTab.locator('meta[name="sanci-draft-binding"]').count(),0);
 const publishedOpener=publicTab.locator('[data-node-id="gallery"]').getByRole('button',{name:'Kép nagyítása: Publikus A dia'});await publishedOpener.click();
 const publishedLightbox=publicTab.getByRole('dialog',{name:'Kép előnézete'});await publishedLightbox.waitFor();assert.equal(await publishedLightbox.locator('img.creator-lightbox-image').getAttribute('src'),'/assets/sanci-v3/glyphs/book.svg');await publishedLightbox.getByRole('button',{name:'Bezárás',exact:true}).click();await publishedLightbox.waitFor({state:'detached'});
 const beforePrivateRequests=requests.filter(r=>r.url.pathname==='/api/admin/media').length;
 // A forged private source in a public DOM is never a grant to request bytes.
 await publishedOpener.evaluate((el,id)=>el.dataset.lightboxSrc='/api/admin/media?id='+id,privateAssets[0]);await publishedOpener.click();
 assert.equal(await publishedLightbox.count(),0);assert.equal(requests.filter(r=>r.url.pathname==='/api/admin/media').length,beforePrivateRequests);
 assert.equal((await guest.request.get(base+'/api/admin/media?id='+privateAssets[0])).status(),401);
 assert.equal((await guest.request.get(base+'/media/'+privateAssets[0])).status(),404);
 await guest.close();await context.close();
});

test('real Worker signed embedded preview follows direct viewport resize without changing public resize behavior',async t=>{
 const {base,requests,db}=await fixture(t);
 const snapshot=JSON.parse(doc('Draft v3',3));
 snapshot.pages[pageId].nodes.text.responsive={desktop:{fontSize:'44px'},tablet:{fontSize:'36px'},mobile:{fontSize:'32px'}};
 Object.assign(snapshot.pages[pageId].nodes.carousel.props,{ratioCustom:'720:580',ratioTabletCustom:'4:3',ratioMobileCustom:'3:4'});
 db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(snapshot),pageId);
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await context.addCookies([{name:'sanci9517_session',value:'test-editor',url:base}]);

 // Ask the real Worker for its normal bound preview, then open the exact
 // Worker-issued binding as the separate preview=1&embed=1 document.
 const outer=await context.newPage();
 const outerResponse=await outer.goto(base+'/p/draft-fixture?preview=1&pageId='+pageId);
 assert.equal(outerResponse.status(),200);
 await outer.locator('.preview-viewport').waitFor();
 const binding=await outer.locator('meta[name="sanci-draft-binding"]').getAttribute('content');
 assert.match(binding,/^[a-f0-9]{64}$/);
 const directUrl=new URL('/p/draft-fixture',base);
 directUrl.searchParams.set('preview','1');directUrl.searchParams.set('pageId',pageId);
 directUrl.searchParams.set('binding',binding);directUrl.searchParams.set('embed','1');
 const direct=await context.newPage();
 const directResponse=await direct.goto(directUrl.href);
 assert.equal(directResponse.status(),200);
 const expectedRatios={Asztali:'720 / 580',Tablet:'4 / 3',Telefon:'3 / 4'};
 const ready=async(scope,font)=>direct.waitForFunction(({scope,font,ratio})=>document.body.dataset.pageHydration==='ready'&&document.querySelector('#content-canvas')?.dataset.previewAuthorScope===scope&&getComputedStyle(document.querySelector('[data-node-id="text"]')).fontSize===font&&getComputedStyle(document.querySelector('[data-node-id="carousel"] .creator-carousel')).getPropertyValue('--creator-carousel-ratio').trim()===ratio,{scope,font,ratio:expectedRatios[scope]});
 await ready('Asztali','44px');
 assert.equal(new URL(direct.url()).searchParams.get('binding'),binding);
 assert.equal(await direct.locator('.preview-toolbar').count(),0,'embedded route stays the child renderer, not the authenticated wrapper');

 const carousel=direct.locator('[data-node-id="carousel"]');
 const carouselGeometry=async page=>page.locator('[data-node-id="carousel"]').evaluate(node=>{
  const track=node.querySelector('.creator-carousel'),image=track.querySelector('img'),rect=el=>{const box=el.getBoundingClientRect();return {width:box.width,height:box.height}};
  return {ratio:getComputedStyle(track).getPropertyValue('--creator-carousel-ratio').trim(),imageRatio:getComputedStyle(image).aspectRatio,track:rect(track),image:rect(image),status:node.querySelector('[data-carousel-status]')?.textContent.trim()};
 });
 const assertMatchesFresh=async(width,height,scope,font)=>{
  const fresh=await context.newPage();await fresh.setViewportSize({width,height});
  try{
   const response=await fresh.goto(directUrl.href);assert.equal(response.status(),200);
   await fresh.waitForFunction(({scope,font,ratio})=>document.body.dataset.pageHydration==='ready'&&document.querySelector('#content-canvas')?.dataset.previewAuthorScope===scope&&getComputedStyle(document.querySelector('[data-node-id="text"]')).fontSize===font&&getComputedStyle(document.querySelector('[data-node-id="carousel"] .creator-carousel')).getPropertyValue('--creator-carousel-ratio').trim()===ratio,{scope,font,ratio:expectedRatios[scope]});
   const resized=await carouselGeometry(direct),loaded=await carouselGeometry(fresh);
   assert.equal(resized.ratio,expectedRatios[scope]);assert.equal(resized.imageRatio,loaded.imageRatio);
   for(const key of ['width','height'])for(const box of ['track','image'])assert.ok(Math.abs(resized[box][key]-loaded[box][key])<=1,`${scope} dynamic ${box} ${key} matches fresh render within 1px`);
   assert.equal(resized.status,'2 / 2');assert.equal(loaded.status,'1 / 2');
  }finally{await fresh.close()}
 };
 await carousel.getByRole('button',{name:'Következő kép',exact:true}).click();
 await direct.waitForFunction(()=>document.querySelector('[data-node-id="carousel"] [data-carousel-status]')?.textContent==='2 / 2');
 const writesBefore=requests.filter(r=>!['GET','HEAD'].includes(r.method)).length;
 assert.equal((await carouselGeometry(direct)).ratio,expectedRatios.Asztali);
 await direct.setViewportSize({width:880,height:900});
 await ready('Tablet','36px');await assertMatchesFresh(880,900,'Tablet','36px');
 await direct.setViewportSize({width:390,height:844});
 await ready('Telefon','32px');await assertMatchesFresh(390,844,'Telefon','32px');
 await direct.waitForFunction(()=>document.querySelector('[data-node-id="carousel"] [data-carousel-status]')?.textContent==='2 / 2');
 assert.equal(new URL(direct.url()).searchParams.get('binding'),binding,'resize keeps the exact authenticated draft binding');
 await direct.setViewportSize({width:880,height:900});await ready('Tablet','36px');await assertMatchesFresh(880,900,'Tablet','36px');
 await direct.setViewportSize({width:1440,height:900});
 await ready('Asztali','44px');await assertMatchesFresh(1440,900,'Asztali','44px');
 await direct.waitForFunction(()=>document.querySelector('[data-node-id="carousel"] [data-carousel-status]')?.textContent==='2 / 2');

 // A fresh mobile load must resolve the same saved responsive branch without
 // relying on the previous desktop frame's in-memory state.
 await direct.setViewportSize({width:390,height:844});
 await direct.reload();
 await ready('Telefon','32px');
 const pageGets=requests.filter(r=>r.method==='GET'&&r.url.pathname==='/api/public/pages'&&r.url.searchParams.get('preview')==='1');
 assert.ok(pageGets.length>=4,'initial bound load, both resizes, and fresh mobile load use the guarded Worker draft route');
 assert.ok(pageGets.every(r=>r.url.searchParams.get('binding')===binding&&r.url.searchParams.get('pageId')===pageId));

 // No cookie may use the same signed URL; it fails closed and never renders
 // the private draft. Public visitors still get the normal responsive route.
 const guest=await browser.newContext({viewport:{width:1280,height:900}});
 await guest.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const guestPage=await guest.newPage();
 const forbidden=await guestPage.goto(directUrl.href);
 assert.equal(forbidden.status(),401);
 assert.equal(await guestPage.getByText('Draft v3',{exact:true}).count(),0);
 assert.equal(await guestPage.locator('meta[name="sanci-draft-binding"]').count(),0);
 const publicResponse=await guestPage.goto(base+'/p/published-fixture');
 assert.equal(publicResponse.status(),200);
 await guestPage.waitForFunction(()=>document.body.dataset.pageHydration==='ready');
 const publicText=guestPage.locator('[data-node-id="text"]');
 assert.equal(await publicText.evaluate(el=>getComputedStyle(el).marginTop),'2px');
 await guestPage.setViewportSize({width:390,height:844});
 await guestPage.waitForFunction(()=>getComputedStyle(document.querySelector('[data-node-id="text"]')).marginTop==='16px');
 await guestPage.setViewportSize({width:1440,height:900});
 await guestPage.waitForFunction(()=>getComputedStyle(document.querySelector('[data-node-id="text"]')).marginTop==='2px');
 assert.equal(await guestPage.locator('meta[name="sanci-draft-binding"]').count(),0);
 assert.equal(requests.filter(r=>!['GET','HEAD'].includes(r.method)).length,writesBefore,'preview resizing, fresh reload, denied access, and public resizing perform no writes');
 await guest.close();await context.close();
});
