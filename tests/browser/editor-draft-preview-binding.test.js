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

const publicRoot=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const pageId='preview-fixture';
const doc=(text,revision)=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,activePageId:pageId,revision,pages:{[pageId]:{id:pageId,rootId:'root',revision,nodes:{root:{id:'root',type:'root',children:['text'],props:{}},text:{id:'text',type:'text',parentId:'root',children:[],responsive:{desktop:{margin:'2px'},tablet:{margin:'8px'},mobile:{margin:'16px'}},props:{text}}}}}});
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
 `);
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('test-editor'),'editor','2999-01-01');
 db.prepare('INSERT INTO pages VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?,?,NULL)').run(pageId,'site-default','draft-fixture','Saved draft','',''+doc('Draft v3',3),doc('Published only',2),1,'published-fixture','Published page','','2026-10-17','2026-10-17');
 const mutate=(revision)=>db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(doc('Draft v'+revision,revision),pageId);
 const env={SITE_HOST_BINDINGS:JSON.stringify({'127.0.0.1':'site-default'}),SITE_MEMBERSHIP_ENFORCEMENT:'enabled',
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
 return {base:'http://127.0.0.1:'+server.address().port,requests,mutate,race:()=>{race=true}};
}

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
 await tab.goto(clean+'&compare=1&desktopWidth=1920&tabletWidth=834&mobileWidth=430&device=mobile');
 for(const [device,width] of [['desktop',1920],['tablet',834],['mobile',430]]){
  const selector='iframe[data-preview-viewport="'+device+'"]';await tab.frameLocator(selector).getByText('Draft v3',{exact:true}).waitFor();
  assert.equal(await tab.locator(selector).evaluate(el=>el.contentWindow.innerWidth),width);
  assert.equal(new URL(await tab.locator(selector).getAttribute('src')).searchParams.get('binding'),binding);
 }
 await tab.locator('#previewCompare').click();await iframe.getByText('Draft v3',{exact:true}).waitFor();
 // After a saved revision changes, a new comparison cannot load the newer
 // draft under the old toolbar's bound snapshot.
 mutate(4);
 await tab.locator('#previewCompare').click();
 for(const device of ['desktop','tablet','mobile']){
  await tab.frameLocator('iframe[data-preview-viewport="'+device+'"]').getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();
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
 await guest.close();await context.close();
});
