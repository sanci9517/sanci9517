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

test('Authored Modal uses inert Canvas, exact draft/publish lifecycle and independent accessible native dialogs',async t=>{
 const initial=createDocument(),pageId=initial.activePageId;let draft=structuredClone(initial),published=structuredClone(initial),version=1;const posts=[];
 const publicDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);
   try{if(request.publish){const page=request.document.pages[pageId];validatePageForPublication(page);Object.values(page.nodes).forEach(validateElementContent);}}catch(error){res.statusCode=422;return json({ok:false,error:{message:error.message}});}
   draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId]}});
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
 const base=`http://127.0.0.1:${server.address().port}`,editor=await browser.newPage({viewport:{width:1366,height:900}}),desktop=await browser.newPage({viewport:{width:1280,height:800}}),mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 for(const page of [editor,desktop,mobile]){page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));}
 await editor.goto(base+'/editor-v2/index.html');
 await editor.locator('.rail-btn[data-tab="elements"]').click();
 await editor.locator('#elementSearch').fill('modal');
 const palette=editor.locator('#elementList .element').filter({hasText:'Modal'});
 assert.equal(getElementCapability('modal').status,'PARTIAL');assert.equal(await palette.isEnabled(),true);
 await palette.click();
 const modals=editor.locator('.node[data-content-type="modal"]');await modals.first().waitFor({state:'attached'});
 const nodeId=await modals.first().getAttribute('data-node-id'),modal=editor.locator(`.node[data-node-id="${nodeId}"]`);
 assert.equal(await modal.locator('dialog').count(),0,'design Canvas does not create an active top-layer dialog');
 await modal.locator('.creator-modal-trigger').click();
 assert.equal(await editor.locator('dialog[open]').count(),0,'clicking the Canvas trigger selects instead of occluding the Editor');
 const select=async target=>{await target.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();};
 await select(modal);
 const field=name=>editor.getByRole('textbox',{name,exact:true});
 assert.equal(await field('Nyitógomb felirata').inputValue(),'Részletek megnyitása');
 await field('Nyitógomb felirata').fill('Tudj meg többet');
 await field('Ablak címe').fill('');
 const warning=editor.locator('.editor-publication-warning');assert.match(await warning.textContent(),/címet/);
 await editor.locator('#publish').click();assert.equal(posts.length,0,'a blank dialog title blocks Publish before request');
 await field('Ablak címe').fill('Rövid tájékoztatás');
 await field('Ablak tartalma').fill('Első sor\n<script>alert(1)</script>');
 await field('Bezárógomb felirata').fill('Csukd be');
 await field('Opcionális hivatkozás felirata').fill('Tovább');
 assert.match(await warning.textContent(),/hivatkozási célt/);
 const href=field('Opcionális hivatkozás');await href.fill('/p/other');assert.equal(await warning.isVisible(),false);
 await href.fill('javascript:alert(1)');assert.equal(await href.getAttribute('aria-invalid'),'true');
 await href.press('Escape');assert.equal(await href.inputValue(),'/p/other');
 const motion=editor.getByRole('combobox',{name:'Ablak animációja',exact:true});assert.equal(await motion.inputValue(),'none');await motion.selectOption('rise');
 // A second independent authored instance gets its own title, body and focus scope.
 await palette.click();await editor.waitForFunction(()=>document.querySelectorAll('.node[data-content-type="modal"]').length===2);
 const second=modals.nth(1),secondId=await second.getAttribute('data-node-id');await select(second);
 await field('Nyitógomb felirata').fill('Hosszabb részletek');await field('Ablak címe').fill('Hosszú leírás');
 const longText=('NincsTörés'.repeat(16)+'\n').repeat(20);
 assert.ok(longText.length<4000);
 await field('Ablak tartalma').fill(longText);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published.pages[pageId].nodes[nodeId],undefined);
 const saved=draft.pages[pageId].nodes[nodeId];assert.equal(saved.metadata.contentVersion,1);assert.equal(saved.props.description,'Első sor\n<script>alert(1)</script>');
 assert.equal(saved.props.href,'/p/other');assert.equal(saved.props.dialogMotion,'rise');assert.equal(draft.pages[pageId].nodes[secondId].props.description,longText);
 // The protected Safe Preview uses the saved draft and actual modal without publishing.
 await desktop.goto(base+'/p/test?preview=1');
 const previewFrame=desktop.frameLocator('.preview-viewport');
 const previewTrigger=previewFrame.getByRole('button',{name:'Tudj meg többet',exact:true});await previewTrigger.waitFor();await previewTrigger.click();
 const previewDialog=previewFrame.getByRole('dialog',{name:'Rövid tájékoztatás'});await previewDialog.waitFor();assert.equal(await previewDialog.evaluate(el=>el.matches(':modal')),true);
 await previewDialog.getByRole('button',{name:'Csukd be',exact:true}).click();assert.equal(await previewDialog.isVisible(),false);assert.equal(posts.length,1);
 await editor.reload();await select(modal);assert.equal(await field('Nyitógomb felirata').inputValue(),'Tudj meg többet');assert.equal(await field('Opcionális hivatkozás').inputValue(),'/p/other');assert.equal(await motion.inputValue(),'rise');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');
 assert.equal(posts.length,2);assert.equal(posts[1].publish,true);
 await desktop.goto(base+'/p/test');
 const open=desktop.locator(`[data-page-node-id="${nodeId}"] [data-creator-modal-open]`),otherOpen=desktop.locator(`[data-page-node-id="${secondId}"] [data-creator-modal-open]`);await open.waitFor();
 const firstDialog=desktop.locator(`[data-page-node-id="${nodeId}"] dialog`),secondDialog=desktop.locator(`[data-page-node-id="${secondId}"] dialog`);
 assert.equal(await firstDialog.isVisible(),false);assert.equal(await secondDialog.isVisible(),false);
 assert.notEqual(await firstDialog.getAttribute('id'),await secondDialog.getAttribute('id'));
 assert.notEqual(await firstDialog.getAttribute('aria-labelledby'),await secondDialog.getAttribute('aria-labelledby'));
 await firstDialog.evaluate(el=>{el.dataset.testOpacityTransitions='0';el.addEventListener('transitionrun',e=>{if(e.target===el&&!e.pseudoElement&&e.propertyName==='opacity')el.dataset.testOpacityTransitions=String(Number(el.dataset.testOpacityTransitions)+1);});});
 await open.focus();await open.press('Enter');await firstDialog.waitFor();
 assert.equal(await firstDialog.getAttribute('data-creator-modal-motion'),'rise');
 const opening=await firstDialog.evaluate(el=>({supported:CSS.supports('transition-behavior','allow-discrete')&&CSS.supports('overlay','auto'),inert:el.inert}));
 assert.equal(opening.supported,true);assert.equal(opening.inert,false);
 await desktop.waitForFunction(id=>Number(document.querySelector(`[data-page-node-id="${id}"] dialog`)?.dataset.testOpacityTransitions)>=1,nodeId); // actual native CSS entry transition
 await firstDialog.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
 assert.equal(await firstDialog.evaluate(el=>el.matches(':modal')),true);assert.equal(await secondDialog.isVisible(),false);
 assert.equal(await open.getAttribute('aria-expanded'),'true');
 assert.equal(await desktop.getByRole('dialog',{name:'Rövid tájékoztatás',exact:true}).count(),1);
 assert.equal(await firstDialog.locator('.creator-modal-description').textContent(),'Első sor\n<script>alert(1)</script>');assert.equal(await firstDialog.locator('script').count(),0);
 assert.equal(await desktop.evaluate(()=>document.activeElement?.textContent),'Csukd be');
 // Native focus containment prevents focusing a background dialog's trigger.
 await otherOpen.evaluate(el=>el.focus());assert.equal(await firstDialog.evaluate(el=>el.contains(document.activeElement)),true);
 await desktop.keyboard.press('Escape');
 const closing=await firstDialog.evaluate(el=>{const style=getComputedStyle(el);return {open:el.open,modal:el.matches(':modal'),inert:el.inert,pointer:style.pointerEvents,focused:document.activeElement?.hasAttribute('data-creator-modal-open'),backgroundHit:(()=>{const trigger=el.parentElement.querySelector('[data-creator-modal-open]'),r=trigger.getBoundingClientRect();return trigger.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()};});
 assert.deepEqual(closing,{open:false,modal:false,inert:true,pointer:'none',focused:true,backgroundHit:true},'the real exit animation never postpones close or focus');
 assert.equal(await desktop.getByRole('dialog',{name:'Rövid tájékoztatás',exact:true}).count(),0,'closed exiting dialog is absent from accessible role queries');
 await desktop.waitForFunction(id=>Number(document.querySelector(`[data-page-node-id="${id}"] dialog`)?.dataset.testOpacityTransitions)>=2,nodeId); // actual CSS exit transition
 await firstDialog.waitFor({state:'hidden'});
 await desktop.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] [data-creator-modal-open]`)?.getAttribute('aria-expanded')==='false',nodeId);assert.equal(await open.evaluate(el=>el===document.activeElement),true);
 await otherOpen.focus();await otherOpen.press('Enter');await secondDialog.waitFor();
 assert.equal(await firstDialog.isVisible(),false);assert.equal(await secondDialog.evaluate(el=>el.matches(':modal')&&document.activeElement===el.querySelector('h2')),true);
 await secondDialog.getByRole('button',{name:'Bezárás',exact:true}).click();assert.equal(await otherOpen.evaluate(el=>el===document.activeElement),true);
 await mobile.goto(base+'/p/test');const mobileOpen=mobile.getByRole('button',{name:'Hosszabb részletek',exact:true});await mobileOpen.waitFor();await mobileOpen.tap();
 const longDialog=mobile.getByRole('dialog',{name:'Hosszú leírás',exact:true});await longDialog.waitFor();
 const geometry=await longDialog.evaluate(el=>{const r=el.getBoundingClientRect(),close=el.querySelector('button').getBoundingClientRect();return {width:r.width,height:r.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,scrollTop:el.scrollTop,viewport:innerWidth,viewportHeight:innerHeight,closeHeight:close.height,top:r.top,bottom:r.bottom}});
 assert.ok(geometry.width<=geometry.viewport-15&&geometry.height<=geometry.viewportHeight-15&&geometry.top>=0&&geometry.bottom<=geometry.viewportHeight,'modal stays inside mobile viewport');
 assert.equal(geometry.scrollTop,0);assert.ok(geometry.scrollHeight>geometry.clientHeight);assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,'long unbroken text does not create horizontal overflow');assert.ok(geometry.closeHeight>=44);
 await longDialog.getByRole('button',{name:'Bezárás',exact:true}).tap();await longDialog.waitFor({state:'hidden'});
 assert.equal(await mobileOpen.evaluate(el=>el===document.activeElement),true);
 const mobileShort=mobile.getByRole('button',{name:'Tudj meg többet',exact:true});await mobile.emulateMedia({reducedMotion:'reduce'});await mobileShort.tap();
 const mobileShortDialog=mobile.getByRole('dialog',{name:'Rövid tájékoztatás',exact:true});await mobileShortDialog.waitFor();assert.equal(await mobileShortDialog.evaluate(el=>el.getAnimations().length),0,'reduced motion is static on physical-sized viewport');
 assert.equal(await mobileShortDialog.getByRole('link',{name:'Tovább',exact:true}).getAttribute('href'),'/p/other');
 await mobileShortDialog.getByRole('link',{name:'Tovább',exact:true}).tap();await mobile.waitForURL(/\/p\/other$/);
 assert.deepEqual(errors,[]);assert.equal(posts.length,2);
});
