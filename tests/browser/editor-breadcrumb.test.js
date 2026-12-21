import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {validatePageForPublication,validateElementContent} from '../../public/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';
import {getElementCapability} from '../../public/editor-v2/core/capability-matrix.js?v=20261205-public-parity-v1';

test('Breadcrumb palette, Inspector, Undo/Redo, Safe Preview and explicit Save/Publish use the canonical navigation pattern',async t=>{
 const initial=createDocument(),pageId=initial.activePageId;let draft=structuredClone(initial),published=structuredClone(initial),version=1;const posts=[];
 const publicDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);
   if(request.publish){const page=request.document.pages[pageId];validatePageForPublication(page);Object.values(page.nodes).forEach(validateElementContent);}
   draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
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
 await editor.locator('.rail-btn[data-tab="elements"]').click();
 await editor.locator('#elementSearch').fill('breadcrumb');
 const palette=editor.locator('#elementList .element').filter({hasText:'Breadcrumb'});
 await palette.waitFor({state:'visible'});
 await editor.waitForFunction(()=>{const button=Array.from(document.querySelectorAll('#elementList .element')).find(candidate=>candidate.textContent.includes('Breadcrumb'));return Boolean(button&&!button.disabled)});
 assert.equal(getElementCapability('breadcrumb').status,'PARTIAL');assert.equal(await palette.isEnabled(),true,'a supported Breadcrumb can be inserted from the real searchable palette');
 await palette.click();
 const breadcrumb=editor.locator('.node[data-content-type="breadcrumb"]');
 await breadcrumb.waitFor({state:'attached'});const nodeId=await breadcrumb.getAttribute('data-node-id');
 assert.equal(await breadcrumb.getByRole('navigation',{name:'Morzsamenü'}).count(),1);
 assert.equal(await breadcrumb.locator('[aria-current="page"]').textContent(),'Jelenlegi oldal');
 const select=async()=>{await breadcrumb.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();};
 await select();
 const repeater=editor.locator('.element-content-controls .content-repeater[data-content-key="items"]'),rows=repeater.locator(':scope > fieldset');
 await editor.getByRole('textbox',{name:'Morzsamenü elnevezése',exact:true}).fill('Oldal útvonala');
 await rows.first().getByRole('textbox',{name:'Oldal neve',exact:true}).fill('Kezdőlap');
 const href=rows.first().getByRole('textbox',{name:'Hivatkozás',exact:true});
 await href.fill('/p/parent');
 await repeater.getByRole('button',{name:'1. elem: Beszúrás alá',exact:true}).press('Enter');
 await editor.waitForFunction(()=>document.activeElement?.closest('fieldset')?.querySelector('legend')?.textContent==='2. elem');
 assert.equal(await rows.count(),2);
 const warning=editor.locator('.editor-publication-warning');assert.match(await warning.textContent(),/oldalnevet/);
 await editor.locator('#publish').click();assert.equal(posts.length,0,'publishing a trail with an unnamed item is rejected without a request');
 await rows.nth(1).getByRole('textbox',{name:'Oldal neve',exact:true}).fill('Hosszú-oldalnév-'.repeat(8));
 assert.equal(await warning.isVisible(),false);
 assert.equal(await breadcrumb.getByRole('navigation',{name:'Oldal útvonala',exact:true}).count(),1);
 assert.equal(await breadcrumb.getByRole('link',{name:'Kezdőlap',exact:true}).getAttribute('href'),'/p/parent');
 assert.equal(await breadcrumb.locator('[aria-current="page"]').count(),1);
 const hrefBad=rows.first().getByRole('textbox',{name:'Hivatkozás',exact:true});
 await hrefBad.fill('javascript:alert(1)');assert.equal(await hrefBad.getAttribute('aria-invalid'),'true');
 assert.equal(await breadcrumb.getByRole('link',{name:'Kezdőlap',exact:true}).getAttribute('href'),'/p/parent');
 await hrefBad.press('Escape');assert.equal(await hrefBad.inputValue(),'/p/parent');
 // Duplicate/reorder already share the same Page Model History, and the final
 // crumb is selected from the current authored order rather than stored state.
 await repeater.getByRole('button',{name:'1. elem: Másolat alá',exact:true}).press('Enter');assert.equal(await rows.count(),3);
 await editor.keyboard.press('Control+z');assert.equal(await rows.count(),2);
 await editor.keyboard.press('Control+Shift+z');assert.equal(await rows.count(),3);
 await repeater.getByRole('button',{name:'2. elem: Eltávolítás',exact:true}).press('Enter');assert.equal(await rows.count(),2);
 await editor.setViewportSize({width:390,height:844});await select();
 assert.equal(await editor.getByRole('textbox',{name:'Morzsamenü elnevezése',exact:true}).inputValue(),'Oldal útvonala');
 assert.equal(posts.length,0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published.pages[pageId].nodes[nodeId],undefined);
 const saved=draft.pages[pageId].nodes[nodeId];assert.equal(saved.metadata.contentVersion,1);assert.deepEqual(saved.props.items,[{text:'Kezdőlap',href:'/p/parent'},{text:'Hosszú-oldalnév-'.repeat(8)}]);
 await editor.reload();await select();assert.equal(await rows.count(),2);
 assert.equal(await rows.first().getByRole('textbox',{name:'Hivatkozás',exact:true}).inputValue(),'/p/parent');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');
 assert.equal(posts.length,2);assert.equal(posts[1].publish,true);
 await live.goto(base+'/p/test');const nav=live.locator(`[data-page-node-id="${nodeId}"] .creator-breadcrumb`);await nav.waitFor();
 assert.equal(await nav.getAttribute('aria-label'),'Oldal útvonala');assert.equal(await nav.getByRole('listitem').count(),2);
 assert.equal(await nav.locator('[aria-current="page"]').textContent(),'Hosszú-oldalnév-'.repeat(8));
 assert.equal(await nav.getByRole('link').count(),1,'the current page is not a redundant focusable link');
 assert.equal(await nav.locator('.creator-breadcrumb-separator').getAttribute('aria-hidden'),'true');
 assert.equal(await nav.locator('ol').evaluate(el=>getComputedStyle(el).flexWrap),'wrap');
 assert.equal(await nav.locator('ol').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'long current-page label fits the mobile trail without horizontal scrolling');
 assert.ok(await nav.getByRole('link').evaluate(el=>el.getBoundingClientRect().height)>=44,'ancestor link has a 44px mobile hit target');
 await nav.getByRole('link').focus();await nav.getByRole('link').press('Enter');await live.waitForURL(/\/p\/parent$/);
 assert.deepEqual(errors,[]);
});
