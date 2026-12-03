import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {validatePageForPublication,validateElementContent} from '../../public/editor-v2/core/authored-content.js?v=20261203-integrations-tiktok-player-v1';
import {getElementCapability} from '../../public/editor-v2/core/capability-matrix.js?v=20261202-persistent-components-v1';

test('Pagination and Search authoring, validation, explicit save/publish and real visitor interactions',async t=>{
 const initial=createDocument(),pageId=initial.activePageId;let draft=structuredClone(initial),published=structuredClone(initial),version=1,catalogRequests=0;const posts=[];
 const publicDir=resolve(import.meta.dirname,'../../public');
 const title='Élő Adás <img onerror=alert(1)>',catalog=[{slug:'live-stream',title,description:'Őszi közvetítés'},{slug:'schedule',title:'Műsorrend',description:'Élő adás időpontja'},{slug:'//evil.test',title:'Élő Adás'}];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);
   try{if(request.publish){const page=request.document.pages[pageId];validatePageForPublication(page);Object.values(page.nodes).forEach(validateElementContent);}}catch(error){return json({ok:false,error:{message:error.message}},422);}
   draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages'){
   if(url.searchParams.get('catalog')==='1'){
    catalogRequests++;
    if(catalogRequests===1)return json({ok:false,error:{message:'unavailable'}},503);
    return json({ok:true,data:{pages:catalog,truncated:false}});
   }
   return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
  }
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const file=resolve(publicDir,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const base=`http://127.0.0.1:${server.address().port}`,editor=await browser.newPage({viewport:{width:1366,height:900}}),live=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));live.on('pageerror',error=>errors.push(error.message));
 await editor.goto(base+'/editor-v2/index.html');
 const insert=async(type,title)=>{await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill(type);const palette=editor.locator('#elementList .element').filter({hasText:title});assert.equal(getElementCapability(type).status,'PARTIAL');assert.equal(await palette.isEnabled(),true);await palette.click();const node=editor.locator(`.node[data-content-type="${type}"]`);await node.waitFor({state:'attached'});return node;};
 const select=async(node)=>{await node.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();};
 const pagination=await insert('pagination','Pagination'),paginationId=await pagination.getAttribute('data-node-id');
 assert.equal(await pagination.locator('[aria-current="page"]').textContent(),'1');assert.equal(await pagination.locator('[aria-disabled="true"]').count(),2);
 await select(pagination);
 const repeater=editor.locator('.element-content-controls .content-repeater[data-content-key="items"]'),rows=repeater.locator(':scope > fieldset'),warning=editor.locator('.editor-publication-warning');
 const rowField=(index,label)=>rows.nth(index).getByRole('textbox',{name:label,exact:true});
 const current=index=>rows.nth(index).getByRole('checkbox',{name:'Aktuális oldal',exact:true});
 await editor.getByRole('textbox',{name:'Lapozó elnevezése',exact:true}).fill('Cikkek lapozása');
 await rowField(0,'Oldal felirata').fill('Első');await rowField(0,'Oldal hivatkozása').fill('/p/one');
 await repeater.getByRole('button',{name:'1. elem: Beszúrás alá',exact:true}).press('Enter');
 assert.equal(await rows.count(),2);assert.match(await warning.textContent(),/oldalfeliratot/);await editor.locator('#publish').click();assert.equal(posts.length,0);
 await rowField(1,'Oldal felirata').fill('Második');await rowField(1,'Oldal hivatkozása').fill('/p/two');await current(1).check();
 assert.match(await warning.textContent(),/Pontosan egy/);await editor.locator('#publish').click();assert.equal(posts.length,0);
 await current(0).uncheck();assert.equal(await warning.isVisible(),false);
 await repeater.getByRole('button',{name:'2. elem: Beszúrás alá',exact:true}).press('Enter');
 await rowField(2,'Oldal felirata').fill('Harmadik');await rowField(2,'Oldal hivatkozása').fill('/p/three');
 assert.equal(await warning.isVisible(),false);assert.equal(await pagination.locator('[aria-current="page"]').textContent(),'Második');assert.equal(await pagination.locator('[rel="prev"]').getAttribute('href'),'/p/one');assert.equal(await pagination.locator('[rel="next"]').getAttribute('href'),'/p/three');
 const search=await insert('search','Search'),searchId=await search.getAttribute('data-node-id');await select(search);
 await editor.getByRole('textbox',{name:'Kereső elnevezése',exact:true}).fill('Tartalomkereső');
 await editor.getByRole('textbox',{name:'Keresés gomb felirata',exact:true}).fill('Keresés indítása');
 assert.equal(await search.getByRole('searchbox').getAttribute('readonly'),'');assert.equal(await search.getByRole('button',{name:'Keresés indítása'}).isDisabled(),true);
 assert.equal(await search.locator('form').evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))),false);assert.equal(catalogRequests,0,'editor preview does not fetch public metadata');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published.pages[pageId].nodes[paginationId],undefined);assert.equal(published.pages[pageId].nodes[searchId],undefined);
 const saved=draft.pages[pageId].nodes;assert.equal(saved[searchId].parentId,saved[paginationId].parentId,'adding beside a selected authored leaf inserts a sibling, not a hidden public child');assert.deepEqual(saved[paginationId].props.items.map(item=>[item.text,item.href,item.current===true]),[['Első','/p/one',false],['Második','/p/two',true],['Harmadik','/p/three',false]]);assert.equal(saved[searchId].props.ariaLabel,'Tartalomkereső');assert.equal(saved[searchId].metadata.contentVersion,1);
 await live.goto(base+'/p/test');await live.waitForLoadState('networkidle');assert.equal(await live.locator('.creator-pagination,.creator-page-search').count(),0,'save does not publish to the live page');
 await editor.reload();await select(pagination);assert.equal(await rows.count(),3);assert.equal(await current(1).isChecked(),true);await select(search);assert.equal(await editor.getByRole('textbox',{name:'Keresés gomb felirata',exact:true}).inputValue(),'Keresés indítása');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');assert.equal(posts.length,2);assert.equal(posts[1].publish,true);assert.equal(catalogRequests,0);
 await live.reload();const nav=live.locator(`[data-page-node-id="${paginationId}"] .creator-pagination`),host=live.locator(`[data-page-node-id="${searchId}"] .creator-page-search`);await nav.waitFor();await host.waitFor();
 assert.equal(await nav.getAttribute('aria-label'),'Cikkek lapozása');assert.equal(await nav.locator('[aria-current="page"]').textContent(),'Második');assert.equal(await nav.getByRole('link').count(),4);assert.equal(await nav.locator('[rel="prev"]').getAttribute('href'),'/p/one');assert.equal(await nav.locator('[rel="next"]').getAttribute('href'),'/p/three');assert.ok(await nav.getByRole('link').first().evaluate(el=>el.getBoundingClientRect().height)>=44);assert.equal(await nav.locator('ol').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 const input=host.getByRole('searchbox',{name:'Tartalomkereső'}),submit=host.getByRole('button',{name:'Keresés indítása'}),status=host.getByRole('status'),results=host.locator('.creator-page-search-results');
 await submit.click();assert.match(await status.textContent(),/legalább egy keresőszót/);await input.fill('elo kozvetites');assert.equal(catalogRequests,0,'typing alone does not fetch metadata');
 await input.press('Enter');await live.waitForFunction(()=>document.querySelector('.creator-page-search-status').textContent.includes('nem érhető el'));assert.equal(catalogRequests,1);
 await host.getByRole('button',{name:'Újrapróbálkozás'}).click();await results.waitFor();assert.equal(await results.getByRole('link').count(),1);assert.equal(await results.getByRole('link').textContent(),title);assert.equal(await results.getByRole('link').getAttribute('href'),'/p/live-stream');assert.equal(await results.locator('img').count(),0);assert.equal(catalogRequests,2);
 await input.fill('private secret');await submit.click();await live.waitForFunction(()=>document.querySelector('.creator-page-search-status').textContent.includes('Nincs egyező oldal'));assert.equal(await results.isVisible(),false);
 await input.fill('elo adas');await submit.click();await results.waitFor();assert.equal(await results.getByRole('link').count(),2);assert.equal(catalogRequests,4,'each explicit search reads fresh published metadata');
 catalog.splice(1,1); // simulate unpublish of second matching page
 await submit.click();await live.waitForFunction(()=>document.querySelector('.creator-page-search-status').textContent.startsWith('1 találat'));
 assert.equal(catalogRequests,5);assert.equal(await results.getByRole('link').count(),1,'a subsequent search does not reuse unpublished metadata');
 await results.getByRole('link').first().focus();await results.getByRole('link').first().press('Enter');await live.waitForURL(/\/p\/live-stream$/);
 assert.deepEqual(errors,[]);
});
