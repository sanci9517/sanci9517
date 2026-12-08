import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createEditorState} from '../../public/editor-v2/core/state.js';
import {createDocument,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js';
import {execute} from '../../public/editor-v2/core/commands.js';
import {PERSISTENCE_TIMEOUT_MS} from '../../public/editor-v2/core/persistence-recovery.js';

test('real save race, offline and ambiguous writes preserve latest local draft and require explicit recovery',async t=>{
 const fixturePage=createPage({id:'recovery-page',name:'Recovery',slug:'recovery'}),fixture=createEditorState(createDocument(fixturePage));
 execute(fixture,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:fixturePage.rootId,props:{text:'Saved original'}}});
 const pageId=fixturePage.id,nodeId=fixture.selection.primaryId,root=resolve(import.meta.dirname,'../../public');
 let saved=structuredClone(fixture.document),version=1,writeMode='normal',releaseWrite,notifyWrite,getMode='normal',lifecycleToken='initial',listLifecycleToken='initial';
 const requests=[],gets=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{if(!res.destroyed){res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))}};
  if(url.pathname==='/api/admin/pages')return json({ok:true,listLifecycleToken,data:url.searchParams.has('archived')?[]:[{id:pageId,slug:'recovery',title:'Recovery',content:saved,revision:99,isPublished:false,parentPageId:null,lifecycleToken,listLifecycleToken}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET'){
    gets.push(version);
    if(getMode==='fail')return json({ok:false,error:{message:'GET failed'}},503);
    return json({ok:true,data:{page:{id:pageId,version,lifecycleToken,document:saved,parentPageId:null,isPublished:false},revisions:[{version,id:'r'+version}]}});
   }
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);requests.push(body);
   if(body.expectedVersion!==version||body.expectedLifecycleToken!==lifecycleToken)return json({ok:false,error:{code:'REVISION_CONFLICT',message:'Concurrent write'}},409);
   const mode=writeMode;writeMode='normal';
   if(mode==='drop')return; // Connection hangs until client times out; server did not commit.
   saved=structuredClone(body.document);version++;
   if(mode==='ambiguous')return; // Committed, but connection never acknowledges.
   if(mode==='hold')await new Promise(resolve=>{releaseWrite=resolve;notifyWrite?.()});
   return json({ok:true,data:{pageId,version,revisionId:'r'+version,published:body.publish,lifecycleToken}});
  }
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Recovery'}});
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 t.after(async()=>{releaseWrite?.();await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const editor=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});
 const errors=[],alerts=[];editor.on('pageerror',error=>errors.push(error.message));editor.on('dialog',async dialog=>{alerts.push(dialog.type());await dialog.accept()});
 editor.setDefaultTimeout(10000);
 await editor.addInitScript(deadline=>{
  const original=window.setTimeout;
  window.setTimeout=(fn,ms,...args)=>original(fn,ms===deadline&&window.testShortDeadline?250:ms,...args);
  Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.testOffline});
 },PERSISTENCE_TIMEOUT_MS);
 await editor.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
 const status=editor.locator('#saveStatus'),panel=editor.locator('#revisionConflict'),save=editor.locator('#save'),retry=editor.locator('#retrySaveRecovery');
 const waitStatus=pattern=>editor.waitForFunction(source=>new RegExp(source).test(document.querySelector('#saveStatus').textContent),pattern.source);
 await waitStatus(/^Mentve$/);
 const openText=async()=>{await editor.locator(`.node[data-node-id="${nodeId}"]`).click();if(!await editor.locator('#inspectorBody').isVisible())await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').nth(1).click()};
 await openText();
 const field=editor.locator('#plain-text-content');
 await field.fill('First submitted draft');
 assert.equal(await editor.evaluate(()=>{const event=new Event('beforeunload',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented}),true);
 writeMode='hold';const started=new Promise(resolve=>{notifyWrite=resolve});
 await save.click();await started;
 assert.equal(await save.isDisabled(),true);assert.equal(await editor.locator('#publish').isDisabled(),true);
 assert.equal(requests[0].expectedVersion,1,'CAS revision must not come from stale list revision 99');assert.equal(requests[0].expectedLifecycleToken,'initial');
 await field.fill('Second local draft');assert.equal(await field.evaluate(e=>document.activeElement===e),true);
 releaseWrite();await waitStatus(/további helyi módosítások/);
 assert.equal(await field.inputValue(),'Second local draft');assert.equal(await field.evaluate(e=>document.activeElement===e),true,'acknowledgment must preserve editing focus');
 assert.equal(saved.pages[pageId].nodes[nodeId].props.text,'First submitted draft');
 await save.click();await waitStatus(/^Mentve$/);
 assert.equal(requests[1].expectedVersion,2);assert.equal(saved.pages[pageId].nodes[nodeId].props.text,'Second local draft');
 assert.equal(await editor.evaluate(()=>{const event=new Event('beforeunload',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented}),false);
 await field.fill('Offline draft');await editor.evaluate(()=>{window.testOffline=true});await save.click();await waitStatus(/Offline/);
 assert.equal(requests.length,2,'offline request never sends');assert.equal(await panel.isVisible(),true);assert.equal(await save.isDisabled(),true);
 await editor.evaluate(()=>{window.testOffline=false});await retry.click();await waitStatus(/^Mentve$/);
 assert.equal(requests.length,3);assert.equal(requests.at(-1).publish,false);
 await field.fill('Unacknowledged draft');
 await editor.evaluate(()=>{window.testShortDeadline=true});
 writeMode='drop';await save.click();await waitStatus(/bizonytalan/);
 assert.equal(await field.inputValue(),'Unacknowledged draft');assert.equal(requests.length,4);assert.equal(await editor.locator('#publish').isDisabled(),true);
 getMode='fail';await retry.click();await waitStatus(/nem ellenőrizhető/);assert.equal(requests.length,4,'failed preflight must not retry a write');
 getMode='normal';await retry.click();await waitStatus(/^Mentve$/);assert.equal(requests.length,5);assert.equal(requests.at(-1).expectedVersion,4);
 await field.fill('Commit without response');writeMode='ambiguous';await save.click();await waitStatus(/bizonytalan/);
 await field.fill('Latest local after unknown outcome');await retry.click();await waitStatus(/Verzióütközés/);
 assert.equal(requests.length,6,'advanced server revision must not authorize another write');
 assert.equal(await field.inputValue(),'Latest local after unknown outcome');
 const downloaded=editor.waitForEvent('download');await editor.locator('#exportConflictDraft').click();const download=await downloaded;
 const exported=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(exported.document.pages[pageId].nodes[nodeId].props.text,'Latest local after unknown outcome');
 assert.equal(exported.baseVersion,5);
 await editor.locator('#reloadConflictPage').click();await waitStatus(/Legfrissebb szerververzió/);
 assert.equal(await panel.isHidden(),true);assert.match(await editor.locator('.page-canvas').innerText(),/Commit without response/);
 assert.equal(requests.length,6);assert.ok(gets.length>=5);assert.deepEqual(errors,[]);
 // External archive→restore preserves draft version but changes the page
 // incarnation. The loaded tab may not silently rebase or lose local work.
 await openText();await field.fill('Local work before external archive restore');
 const unchangedVersion=version,oldLifecycle=lifecycleToken; lifecycleToken=crypto.randomUUID();listLifecycleToken=crypto.randomUUID();
 await save.click();await waitStatus(/Verzióütközés/);assert.equal(requests.length,7);assert.equal(requests.at(-1).expectedVersion,unchangedVersion);assert.equal(requests.at(-1).expectedLifecycleToken,oldLifecycle);assert.equal(version,unchangedVersion);
 assert.equal(await field.inputValue(),'Local work before external archive restore');assert.equal(await panel.isVisible(),true);assert.equal(await save.isDisabled(),true);
 assert.equal(saved.pages[pageId].nodes[nodeId].props.text,'Commit without response');assert.deepEqual(errors,[]);

});
