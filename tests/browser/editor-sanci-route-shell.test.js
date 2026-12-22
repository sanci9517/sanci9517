import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js';
import {assertValidEditorDocument} from '../../public/editor-v2/core/validation.js';
import {validatePublicSanciShell} from '../../public/editor-v2/core/sanci-site-shell.js';
const publicDir=resolve(import.meta.dirname,'../../public');
test('Editor opt-in route and shared shell are draft-only until confirmed publication; visitor shell collapses and falls back',async t=>{
 const initial=createDocument(createPage({id:'existing',name:'Meglévő oldal',slug:'existing'}),{modern:true});initial.siteId='site-default';
 const drafts=new Map([['existing',initial]]), published=new Map([['existing',structuredClone(initial)]]),pages=new Map([['existing',{id:'existing',slug:'existing',title:'Meglévő oldal',revision:1,isPublished:true,publishedRevisionVersion:1}]]);
 const creates=[],writes=[],queries=[];let invalidShell=false;
 const lookup=slug=>[...pages.values()].find(x=>x.slug===slug);
 const publicDoc=slug=>{const row=lookup(slug);return row?published.get(row.id)?.pages[row.id]:null};
 const staticPage='<html lang="hu"><body><h1>Eredeti fix Shop</h1></body></html>';
 const html=await readFile(resolve(publicDir,'visual-page.html'),'utf8');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
  const body=async()=>{let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw)};
  if(url.pathname==='/api/admin/pages'&&req.method==='GET')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[...pages.values()]});
  if(url.pathname==='/api/admin/pages'&&req.method==='POST'){
   const data=await body();creates.push(data);assert.equal(data.isPublished,false);assertValidEditorDocument(data.document);
   data.document.siteId='site-default';drafts.set(data.id,structuredClone(data.document));pages.set(data.id,{id:data.id,slug:data.slug,title:data.title,revision:1,isPublished:false,publishedRevisionVersion:0});
   return json({ok:true,data:{id:data.id,isPublished:false,version:1}});
  }
  if(url.pathname==='/api/admin/editor'){
   const id=url.searchParams.get('pageId'),meta=pages.get(id);
   if(req.method==='GET')return json({ok:true,data:{page:{id,document:drafts.get(id),publishedRevisionId:meta.isPublished?'published-'+meta.revision:null},revisions:[{id:'revision-'+meta.revision,version:meta.revision}]}});
   const data=await body();writes.push(data);
   if(data.action==='unpublish'){published.delete(id);meta.isPublished=false;return json({ok:true,data:{pageId:id,version:meta.revision,published:false}})}
   assertValidEditorDocument(data.document);data.document.siteId='site-default';drafts.set(id,structuredClone(data.document));meta.revision++;
   if(data.publish){published.set(id,structuredClone(data.document));meta.isPublished=true;meta.publishedRevisionVersion=meta.revision}
   return json({ok:true,data:{pageId:id,version:meta.revision,revisionId:'revision-'+meta.revision,published:Boolean(data.publish)}});
  }
  if(url.pathname==='/api/public/pages'){
   const slug=url.searchParams.get('slug');queries.push(slug);const model=publicDoc(slug);if(!model)return json({ok:false,error:{message:'not found'}},404);
   const shell=publicDoc('sanci-site-shell'),siteShell=shell&&url.searchParams.get('siteShell')==='1'?(invalidShell?{...shell,metadata:{}}:shell):null;
   return json({ok:true,data:{id:model.id,slug,title:model.name,description:'',content:model,...(siteShell?{siteShell}:{})}});
  }
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
  if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Teszt'}});
  if(url.pathname==='/shop/'){
   res.setHeader('content-type','text/html');if(!publicDoc('sanci-route-shop'))return res.end(staticPage);
   return res.end(html.replace('__SANCI_SHELL__','1').replace('</head>','<meta name="sanci-page-slug" content="sanci-route-shop"></head>'));
  }
  const file=resolve(publicDir,'.'+url.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),visitor=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 for(const page of [editor,visitor]){page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))}
 await editor.goto(base+'/editor-v2/index.html');await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
 const openTemplate=async id=>{await editor.locator('#newPage').click();await editor.locator('#newPageTemplateCategory').selectOption('sanci');await editor.locator('[data-template-id="'+id+'"]').click();await editor.locator('#newPageRouteChoice').waitFor();assert.equal(await editor.locator('#newPageBindRoute').isChecked(),false)};
 const bindCreate=async slug=>{await editor.locator('#newPageBindRoute').check();assert.equal(await editor.locator('#newPageSlug').inputValue(),slug);assert.equal(await editor.locator('#newPageSlug').evaluate(e=>e.readOnly),true);await editor.locator('#createNewPage').click();await editor.locator('#newPageDialog').waitFor({state:'hidden'});await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('piszkozat')||document.querySelector('#saveStatus')?.textContent==='Mentve')};
 const save=async()=>{await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'))};
 const publish=async()=>{editor.once('dialog',d=>d.accept());await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva')};
 await openTemplate('sanci-native-shop');await editor.locator('#newPageName').fill('Szerkeszthető Shop');
 await bindCreate('sanci-route-shop');const bound=creates[0].document.pages[creates[0].id];assert.equal(bound.metadata.sanciPublicRoute,'/shop/');
 await visitor.goto(base+'/shop/');await visitor.getByRole('heading',{name:'Eredeti fix Shop'}).waitFor();
 await save();assert.equal(writes.at(-1).publish,false);
 editor.once('dialog',d=>d.dismiss());await editor.locator('#publish').click();assert.equal(writes.filter(w=>w.publish).length,0);
 await visitor.reload();await visitor.getByRole('heading',{name:'Eredeti fix Shop'}).waitFor();
 await publish();
 await visitor.reload();await visitor.locator('#content-canvas [data-node-id]').first().waitFor();assert.ok(queries.includes('sanci-route-shop'));
 assert.equal(await visitor.locator('header.site-header').isVisible(),true);assert.equal(await visitor.locator('.content-hero').isVisible(),false);
 await openTemplate('sanci-native-site-shell');await editor.locator('#newPageName').fill('Szerkeszthető keret');await bindCreate('sanci-site-shell');
 const shell=creates[1].document.pages[creates[1].id];const shellRegions=validatePublicSanciShell(shell,{siteId:'site-default'});assert.ok(shellRegions);
 const consentLink=Object.values(shell.nodes).find(n=>n.type==='link'&&n.name==='Admin');
 await editor.locator('.node[data-node-id="'+consentLink.id+'"]').evaluate(el=>el.click());
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
 const channelField=editor.getByRole('textbox',{name:'Twitch webhelyengedély csatornája'});
 await channelField.fill('twitchdev');await channelField.press('Tab');
 const privacyField=editor.getByRole('textbox',{name:'Hivatkozás',exact:true});await privacyField.fill('https://www.twitch.tv/p/en/legal/privacy-notice/');await privacyField.press('Tab');
 await save();
 const savedShell=writes.at(-1).document.pages[creates[1].id];assert.equal(savedShell.nodes[consentLink.id].props.twitchSiteConsentChannel,'twitchdev');assert.equal(validatePublicSanciShell(savedShell).twitchConsentChannel,'twitchdev');

 await visitor.reload();await visitor.locator('#content-canvas [data-node-id]').first().waitFor();assert.equal(await visitor.locator('[data-native-sanci-shell-region]').count(),0);
 await publish();await visitor.reload();
 const header=visitor.locator('[data-native-sanci-shell-region="header"]'),footer=visitor.locator('[data-native-sanci-shell-region="footer"]');await header.waitFor();await footer.waitFor();await visitor.locator('.twitch-site-consent-preferences').waitFor({state:'visible'});await visitor.getByRole('button',{name:'Nem engedélyezem',exact:true}).click();assert.equal(await visitor.locator('header.site-header').isVisible(),false);assert.equal(await header.getByRole('link',{name:'Élő adás · Twitch'}).count(),1);
 await visitor.setViewportSize({width:390,height:900});const directory=header.locator('details.sanci-shell-directory'),directorySummary=directory.locator(':scope > summary');await directory.waitFor();await directorySummary.click();await visitor.waitForFunction(()=>document.querySelector('[data-native-sanci-shell-region="header"] details.sanci-shell-directory')?.open===true);assert.equal(await directory.evaluate(e=>e.open),true);const communityLink=directory.getByRole('link',{name:'Közösség',exact:true});await communityLink.waitFor({state:'visible'});assert.ok(await communityLink.isVisible());await directorySummary.press('Escape');await visitor.waitForFunction(()=>document.querySelector('[data-native-sanci-shell-region="header"] details.sanci-shell-directory')?.open===false);assert.equal(await directory.evaluate(e=>e.open),false);
 invalidShell=true;await visitor.reload();await visitor.locator('#content-canvas [data-node-id]').first().waitFor();assert.equal(await visitor.locator('[data-native-sanci-shell-region]').count(),0);assert.equal(await visitor.locator('header.site-header').isVisible(),true);
 assert.deepEqual(errors,[]);
});
