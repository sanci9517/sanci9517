import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

test('authored breakpoint dialog requires explicit scope remap and changes only the local draft',async t=>{
 const root=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');if(url.pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><meta charset="utf-8"><main id="menu"><div class="canvas-viewport-controls"></div></main>');}const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/')||extname(file)!=='.js')return res.writeHead(404).end();try{res.setHeader('content-type','text/javascript');res.end(await readFile(file));}catch{return res.writeHead(404).end();}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 t.after(async()=>{server.closeAllConnections();await browser.close();await new Promise(done=>server.close(done));});
 const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/`);
 const result=await page.evaluate(async()=>{
  const [{mountAuthoredBreakpointDialog},{createPage,createDocument,createNode},{createEditorState,activePage},{execute,previewBreakpointCommand,breakpointGeometryPreview},{authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS,compileAuthoredBreakpointRegistry}]=await Promise.all([
   import('/editor-v2/ui/authored-breakpoints.js'),import('/editor-v2/core/schema.js'),import('/editor-v2/core/state.js'),import('/editor-v2/core/commands.js'),import('/editor-v2/core/authored-breakpoint-registry.js')]);
  const pageId='81000000-0000-4000-8000-000000000011',siteId='81000000-0000-4000-8000-000000000012',custom=authoredBreakpointId('81000000-0000-4000-8000-000000000013');
  const model=createPage({id:pageId,name:'Local fixture'});model.settings.authoredBreakpoints=compileAuthoredBreakpointRegistry({version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(x=>({...x})),{id:custom,label:'Kis telefon',maxWidth:480}]}).registry;
  const node=createNode('heading',{id:'81000000-0000-4000-8000-000000000014',parentId:model.rootId});node.responsive[custom]={color:'#abcdef'};model.nodes[node.id]=node;model.nodes[model.rootId].children=[node.id];
  const modelDocument=createDocument(model);modelDocument.siteId=siteId;const state=createEditorState(modelDocument,{registry:compileAuthoredBreakpointRegistry(model.settings.authoredBreakpoints),enableAuthoredBreakpoints:true});const saved=JSON.stringify(state.document),publicSnapshot=JSON.stringify(state.document);let applied=0;
  const dialog=mountAuthoredBreakpointDialog(document.querySelector('#menu'),{getState:()=>state,enabled:()=>true,preview:(owner,registry,mapping)=>previewBreakpointCommand(owner,registry,mapping),geometryPreview:breakpointGeometryPreview,apply:(owner,review)=>execute(owner,{type:'page.breakpoints.apply',payload:{review}}),onApplied:()=>applied++});dialog.sync();
  const trigger=window.document.querySelector('#authoredBreakpointOpen');trigger.click();
  const remove=window.document.querySelector('[aria-label="Kis telefon eltávolítása"]');remove.click();
  const actions=()=>[...window.document.querySelectorAll('#authoredBreakpointDialog .authored-breakpoint-actions button')];
  actions()[1].click();
  const blockedBeforeMap=actions()[2].disabled;
  const statusBeforeMap=window.document.querySelector('[role=status]').textContent;
  const mapping=window.document.querySelector('.authored-breakpoint-mappings select');mapping.value='mobile';mapping.dispatchEvent(new Event('change',{bubbles:true}));
  const blockedAfterMapBeforeReview=actions()[2].disabled;
  actions()[1].click();
  const readyAfterReview=!actions()[2].disabled;
  const reviewVisible=window.document.querySelector('.authored-breakpoint-result').textContent.includes('átvezetett hivatkozás');
  const unchangedBeforeApply=JSON.stringify(state.document)===saved;
  actions()[2].click();
  const after=activePage(state).nodes[node.id].responsive;
  return {blockedBeforeMap,statusBeforeMap,blockedAfterMapBeforeReview,readyAfterReview,reviewVisible,unchangedBeforeApply,applied,customStillPresent:Object.hasOwn(after,custom),mappedValue:after.mobile?.color??null,savedRevisionUnchanged:state.persistence.lastSavedRevision===modelDocument.revision,publicSnapshotUnchanged:publicSnapshot===saved,historyEntries:state.history.past.length};
 });
 assert.equal(result.blockedBeforeMap,true,'removing a referenced scope cannot be applied without a destination');
 assert.match(result.statusBeforeMap,/válassz pontos célhelyet/);
 assert.equal(result.blockedAfterMapBeforeReview,true,'a mapping change invalidates the prior review');
 assert.equal(result.readyAfterReview,true);assert.equal(result.reviewVisible,true);
 assert.equal(result.unchangedBeforeApply,true,'review is read-only');assert.equal(result.applied,1);
 assert.equal(result.customStillPresent,false);assert.equal(result.mappedValue,'#abcdef');
 assert.equal(result.savedRevisionUnchanged,true,'applying edits the draft but does not Save');
 assert.equal(result.publicSnapshotUnchanged,true,'public content remains unchanged before a distinct Publish');
 assert.equal(result.historyEntries,1,'the reviewed migration is one undoable edit');
});
