import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright';
import { hashSessionToken } from '../../src/core/auth/session.ts';
import { instantiateSanciSiteShell } from '../../public/editor-v2/core/sanci-site-shell.js';
import worker from '../../src/index.ts';

const publicDir=resolve(import.meta.dirname,'../../public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const sites=[{id:'site-default',origin:'https://canonical.test',name:'Sanci9517',token:'A-only published text'},{id:'site-b',origin:'https://other.test',name:'Másik Alkotó',token:'B-only published text'}];

function doc(id,siteId,text){return JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId,activePageId:id,pages:{[id]:{id,rootId:'root',nodes:{root:{id:'root',type:'root',children:['text','community'],props:{}},text:{id:'text',type:'text',children:[],props:{text}},community:{id:'community',type:'community',name:'Közösség',children:[],props:{}}}}}})}

function fixture(t){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,archived_at TEXT,is_published INTEGER,published_slug TEXT,published_title TEXT,published_description TEXT,published_content_json TEXT,content_json TEXT,sort_order INTEGER,updated_at TEXT,published_at TEXT);
 CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT,updated_at TEXT);
 CREATE TABLE site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,updated_at TEXT,PRIMARY KEY(site_id,key));
 CREATE TABLE site_navigation(site_id TEXT PRIMARY KEY,published_json TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));`);
 const insert=db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,NULL,1,?,?,?,?,?,?,?,?)');
 for(const site of sites){
  db.prepare('INSERT INTO sites VALUES(?,?,?)').run(site.id,site.name,'active');
  db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').run(new URL(site.origin).hostname,site.id,'verified','2026-01-01');
  for(const slug of ['sample','home']){
   const id=site.id+'-'+slug, title=site.name+' '+slug;
   insert.run(id,site.id,slug,title,'',slug,title,'',doc(id,site.id,site.token),doc(id,site.id,site.id+' PRIVATE DRAFT'),1,'2026-12-01','2026-12-01');
  }
  // Deliberately include one foreign page ID in the published tree. The public
  // resolver must omit it, even when the two tenants have identical slugs.
  const foreign=sites.find(other=>other.id!==site.id);
  db.prepare('INSERT INTO site_navigation VALUES(?,?)').run(site.id,JSON.stringify({schemaVersion:1,items:[{id:'own',type:'page',pageId:site.id+'-home',children:[]},{id:'foreign',type:'page',pageId:foreign.id+'-home',children:[]}]}));
 }
 const env={SITE_HOST_BINDINGS:JSON.stringify(Object.fromEntries(sites.map(s=>[new URL(s.origin).hostname,s.id]))),SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(sql){const stmt=db.prepare(sql);let args=[];return{bind(...values){args=values;return this},async first(){return stmt.get(...args)??null},async all(){return{results:stmt.all(...args)}}}}},ASSETS:{async fetch(req){const url=new URL(req.url);const path=resolve(publicDir,'.'+url.pathname);if(!path.startsWith(publicDir+'/'))return new Response(null,{status:404});try{return new Response(await readFile(path),{headers:{'Content-Type':mime[extname(path)]||'application/octet-stream'}})}catch{return new Response(null,{status:404})}}}};
 t.after(()=>db.close());
 return {env,db};
}

test('two verified hosts have isolated published pages, navigation and pre-script HTML',async t=>{
 const {env}=fixture(t);
 for(let i=0;i<sites.length;i++){
  const site=sites[i],foreign=sites[1-i];
  const get=path=>worker.fetch(new Request(site.origin+path),env,{});
  const page=await get('/p/sample');assert.equal(page.status,200);
  const raw=await page.text();
  if(i===1){assert.doesNotMatch(raw,/<title>[^<]*Sanci9517|data-site-name class="brand-fallback">Sanci9517|sandor\.bogadi95@gmail\.com/i);assert.match(raw,/data-sanci-shell="0"/)}
  const published=await get('/api/public/pages?slug=sample');assert.equal(published.status,200);const body=await published.text();assert.match(body,new RegExp(site.token));assert.doesNotMatch(body,new RegExp(foreign.token+'|PRIVATE DRAFT'));
  const nav=await get('/api/public/navigation');assert.equal(nav.status,200);const navData=(await nav.json()).data.items;assert.deepEqual(navData.map(item=>item.label),[site.name+' home']);
  const settings=await get('/api/public/site-settings');assert.equal(settings.status,200);assert.equal((await settings.json()).siteName,site.name);
 }
});

test('two verified hosts render only their own published page and navigation branding',async t=>{
 const {env}=fixture(t),servers=[];let browser;
 t.after(async()=>{await browser?.close();for(const server of servers)await new Promise(done=>server.close(done))});
 for(const site of sites){
  const server=createServer(async(req,res)=>{try{const result=await worker.fetch(new Request(site.origin+req.url,{headers:req.headers}),env,{});res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))}catch(error){res.writeHead(500).end(String(error))}});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));servers.push(server);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const tab=await browser.newPage({viewport:{width:1280,height:800}});
 for(let i=0;i<sites.length;i++){
  const site=sites[i],foreign=sites[1-i],base='http://127.0.0.1:'+servers[i].address().port;
  const response=await tab.goto(base+'/p/sample');assert.equal(response.status(),200);
  const raw=await response.text();
  if(i===1){assert.doesNotMatch(raw,/<title>[^<]*Sanci9517|data-site-name class="brand-fallback">Sanci9517|sandor\.bogadi95@gmail\.com/i);assert.match(raw,/data-sanci-shell="0"/)}
  await tab.locator('#content-canvas').getByText(site.token,{exact:true}).waitFor();
  assert.doesNotMatch(await tab.locator('#content-canvas').textContent(),new RegExp(foreign.token+'|PRIVATE DRAFT'));
  assert.equal(await tab.title(),site.name+' sample'+(i===0?' — Sanci9517':''));
  await tab.locator('[data-menu-panel] .menu-nav-title').first().waitFor({state:'attached'});
  const menu=await tab.locator('[data-menu-panel]').textContent();
  assert.match(menu,new RegExp(site.name+' home'));
  assert.doesNotMatch(menu,new RegExp(foreign.name+' home'));
  if(i===0){assert.match(menu,/A SANCI világa/);assert.match(await tab.locator('#content-canvas').textContent(),/Sanci9517 közösséghez/)}
  else{assert.doesNotMatch(menu,/SANCI/i);assert.doesNotMatch(await tab.locator('#content-canvas').textContent(),/Sanci9517/i);assert.equal(await tab.locator('[data-native-sanci-shell-region]').count(),0)}
 }
});


test('authenticated saved Preview toolbar combines independently saved shared shell and body at desktop and mobile',async t=>{
 const {env,db}=fixture(t),site=sites[0],slug='sanci-site-shell',id='private-shell-body';
 env.SITE_MEMBERSHIP_ENFORCEMENT='enabled';
 db.exec(`INSERT INTO users VALUES('preview-user','fixture@example.test','Preview editor','editor',1);
  INSERT INTO site_memberships VALUES('site-default','preview-user','editor','active');`);
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('preview-session'),'preview-user','2999-01-01');
 const shell=instantiateSanciSiteShell({id,slug});shell.siteId='site-default';
 const page=shell.pages[id],label=Object.values(page.nodes).find(node=>node.metadata.sanciShellMenuLabel);
 label.props.text='Szerkesztett menü';
 const foot=Object.values(page.nodes).find(node=>node.name==='Szerzői jelölés');foot.props.text='Külön mentett lábléc';
 db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,NULL,0,NULL,NULL,NULL,NULL,?,?,?,NULL)')
  .run(id,'site-default',slug,'Mentett fejléc és lábléc','',JSON.stringify(shell),3,'2026-12-21');
 const headers={Cookie:'sanci9517_session=preview-session'};
 const denied=await worker.fetch(new Request(site.origin+'/p/sample?preview=1&shellDraft=1'),env,{});
 assert.equal(denied.status,401);assert.doesNotMatch(await denied.text(),/Szerkesztett menü/);
 const unboundFrame=await worker.fetch(new Request(site.origin+'/p/sample?preview=1&embed=1&shellDraft=1',{headers}),env,{});
 assert.equal(unboundFrame.status,400);
 let browser,toggleReads=0;
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(site.origin+req.url);
   if(url.pathname==='/api/public/pages'&&url.searchParams.get('shellDraft')==='1'){
    // Verify only the shape and presence; never retain or log the binding.
    assert.match(url.searchParams.get('binding'),/^[a-f0-9]{64}$/);assert.match(url.searchParams.get('shellBinding'),/^[a-f0-9]{64}$/);toggleReads++;
   }
   const result=await worker.fetch(new Request(url,{headers:req.headers}),env,{});
   res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 t.after(async()=>{await browser?.close();await new Promise(done=>{server.close(done);server.closeAllConnections()})});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const base='http://127.0.0.1:'+server.address().port,context=await browser.newContext({viewport:{width:1440,height:840}});
 await context.addCookies([{name:'sanci9517_session',value:'preview-session',url:base}]);
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const tab=await context.newPage();tab.setDefaultTimeout(10000);
 const response=await tab.goto(base+'/p/sample?preview=1',{waitUntil:'domcontentloaded'});
 assert.equal(response.status(),200);assert.match(response.headers()['cache-control'],/private.*no-store/);
 const toggle=tab.getByRole('button',{name:'Mentett fejléc- és láblécpiszkozat'}),view=()=>tab.frameLocator('iframe.preview-viewport');
 await view().locator('#content-canvas').getByText(/site-default PRIVATE DRAFT/).waitFor();
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');assert.equal(await view().locator('[data-native-sanci-shell-region]').count(),0);
 await toggle.click();
 const header=()=>view().locator('[data-native-sanci-shell-region="header"]');
 await header().getByText('Szerkesztett menü',{exact:true}).waitFor();
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.equal(await view().locator('[data-native-sanci-shell-region="footer"]').getByText('Külön mentett lábléc').count(),1);
 assert.equal(await view().locator('#content-canvas').getByText(/site-default PRIVATE DRAFT/).count(),1);
 const directory=()=>header().locator('details.sanci-shell-directory'),summary=()=>directory().locator('summary');
 await summary().press('Enter');
 assert.equal(await directory().evaluate(el=>el.open),true);
 assert.equal(await directory().getByRole('link',{name:'Adásrend'}).getAttribute('href'),'/adasrend/');
 assert.equal(await directory().getByRole('link',{name:'Kapcsolat'}).getAttribute('href'),'/kapcsolat/');
 assert.equal(await view().locator('[data-native-sanci-shell-region="footer"]').getByRole('link',{name:'Admin'}).getAttribute('href'),'/admin');
 await directory().getByRole('link',{name:'Adásrend'}).press('Escape');
 assert.equal(await directory().evaluate(el=>el.open),false);
 assert.equal(await summary().evaluate(el=>el===document.activeElement),true);
 await tab.getByRole('button',{name:'Mobil',exact:true}).click();
 await summary().waitFor();
 assert.equal(await view().locator('body').evaluate(el=>innerWidth),390);
 await summary().press('Space');
 assert.equal(await directory().evaluate(el=>el.open),true);
 assert.equal(await directory().getByRole('link',{name:'Shop'}).getAttribute('href'),'/shop/');
 assert.ok(await view().locator('body').evaluate(el=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.ok(toggleReads>=2);
 // A saved shell edit after the wrapper pins it is never silently swapped
 // into another device frame; the visitor must reopen/reselect the draft.
 db.prepare('UPDATE pages SET title=? WHERE id=?').run('Later draft title',id);
 await tab.getByRole('button',{name:'Tablet',exact:true}).click();
 await view().getByRole('heading',{name:'Előnézet nem érhető el'}).waitFor();
 assert.equal(await view().locator('[data-native-sanci-shell-region]').count(),0);
 const photo=await tab.goto(base+'/p/sample',{waitUntil:'domcontentloaded'});
 assert.equal(photo.status(),200);
 await tab.locator('#content-canvas').getByText(site.token,{exact:true}).waitFor();
 assert.equal(await tab.getByText('Szerkesztett menü',{exact:true}).count(),0);
 assert.equal(await tab.getByText('Külön mentett lábléc',{exact:true}).count(),0);
 // The active menu cue uses only a verified canonical Page Model route,
 // while its href remains the original authored public destination.
 const canonicalId='fixture-canonical-schedule',canonicalSlug='sanci-route-schedule';
 const marked=JSON.parse(doc(canonicalId,'site-default','Canonical private body'));
 Object.assign(marked.pages[canonicalId],{slug:canonicalSlug,metadata:{sanciPublicRoute:'/adasrend/'}});
 db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,NULL,0,NULL,NULL,NULL,NULL,?,?,?,NULL)')
  .run(canonicalId,'site-default',canonicalSlug,'Adásrend próba','',JSON.stringify(marked),4,'2026-12-21');
 const markedResponse=await tab.goto(base+'/p/'+canonicalSlug+'?preview=1&shellDraft=1',{waitUntil:'domcontentloaded'});
 assert.equal(markedResponse.status(),200);
 await summary().press('Enter');
 assert.equal(await directory().getByRole('link',{name:'Adásrend'}).getAttribute('aria-current'),'page');
 assert.equal(await directory().getByRole('link',{name:'Adásrend'}).getAttribute('href'),'/adasrend/');
 await toggle.click();
 await view().locator('#content-canvas').getByText('Canonical private body',{exact:true}).waitFor();
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.equal(await view().locator('[data-native-sanci-shell-region]').count(),0);

});
