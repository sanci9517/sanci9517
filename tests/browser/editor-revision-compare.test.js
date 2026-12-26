import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js';
import {createEditorState} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';

test('page revision comparison shows a read-only diff against the current draft',async t=>{
 const model=createEditorState(createDocument(createPage({id:'revision-page',name:'Revision compare',slug:'revision-compare'}))),pageId=model.document.activePageId,rootId=model.document.pages[pageId].rootId;
 execute(model,{type:'element.add',payload:{type:'text',parentId:rootId,name:'Történet',props:{text:'Mostani szöveg'}}});
 const nodeId=model.selection.primaryId;execute(model,{type:'element.add',payload:{type:'text',parentId:rootId,name:'Új réteg',props:{text:'Csak a legfrissebb mentésben'}}});const addedNodeId=model.selection.primaryId,current=structuredClone(model.document);current.siteId='site-a';current.revision=3;current.pages[pageId].revision=3;current.pages[pageId].metadata={title:'Draft metadata'};current.themeTokens={primary:'#222'};
 const middle=structuredClone(current);middle.revision=2;middle.pages[pageId].revision=2;delete middle.pages[pageId].nodes[addedNodeId];middle.pages[pageId].nodes[rootId].children=middle.pages[pageId].nodes[rootId].children.filter(id=>id!==addedNodeId);middle.pages[pageId].nodes[nodeId].props.text='Köztes szöveg';
 const historical=structuredClone(middle);historical.revision=1;historical.pages[pageId].revision=1;historical.pages[pageId].nodes[nodeId].props.text='Régi szöveg';historical.pages[pageId].metadata={title:'Published metadata'};historical.themeTokens={primary:'#111'};
 const writes=[],reads=[],root=resolve(import.meta.dirname,'../../public');let published=structuredClone(current),foreignRevisionVersion=0;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data))};
  if(url.pathname==='/api/admin/pages')return json({ok:true,listLifecycleToken:'initial',data:url.searchParams.has('archived')?[]:[{id:pageId,slug:'revision-compare',title:'Revision compare',content:current,revision:3,isPublished:true,lifecycleToken:'initial',listLifecycleToken:'initial'}]});
  if(url.pathname==='/__test/foreign-revision'){foreignRevisionVersion=Number(url.searchParams.get('version'))||0;return json({ok:true})}
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET'){
    reads.push(url.searchParams.get('revision'));
    if(url.searchParams.has('revision')){const version=Number(url.searchParams.get('revision'));return version===1?json({ok:true,data:{ownerUserId:'owner-a',pageId,version:1,document:historical}}):version===2?json({ok:true,data:{ownerUserId:foreignRevisionVersion===version?'owner-b':'owner-a',pageId,version:2,document:middle}}):version===3?json({ok:true,data:{ownerUserId:foreignRevisionVersion===version?'owner-b':'owner-a',pageId,version:3,document:current}}):json({ok:false,error:{code:'REVISION_NOT_FOUND',message:'Not found'}},404)}
    if(url.searchParams.get('comparePublished')==='1')return json({ok:true,data:{ownerUserId:'owner-a',pageId,version:3,publishedRevisionId:'published-revision-1',publishedDocument:historical}});
    return json({ok:true,data:{ownerUserId:'owner-a',page:{id:pageId,document:current,version:3,lifecycleToken:'initial',isPublished:true,publishedRevisionId:'r1'},revisions:[{id:'r3',version:3,note:'Current draft'},{id:'r2',version:2,note:'Middle draft'},{id:'r1',version:1,note:'Older draft'}]}});
   }
   let raw='';for await(const chunk of req)raw+=chunk;writes.push({method:req.method,body:raw});return json({ok:false,error:{message:'Unexpected write'}},500);
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,content:published.pages[pageId]}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Revision compare'}});
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(done=>server.close(done))});
 const editor=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];editor.setDefaultTimeout(10000);editor.on('pageerror',error=>errors.push(error.message));
 await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
 await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
 await editor.evaluate(()=>window.sanciEditor?.showLeftTab?.('pages',{save:false}));
 const history=editor.locator('#revisionList');assert.equal(await history.locator('.revision-row').filter({hasText:/v3(?![0-9])/u}).count(),1,'the adjacent pair control does not duplicate another revision number in the row text');await history.getByRole('button',{name:'v1 összehasonlítása a jelenlegi piszkozattal'}).click();
 const comparison=editor.locator('#revisionCompare');await comparison.getByText('Módosított rétegek (2)',{exact:true}).waitFor();
 assert.match(await comparison.innerText(),/v1 mentés.*jelenlegi piszkozat \(v3\)/u);
 assert.match(await comparison.innerText(),/Oldal\/dokumentum eltérések \(2\)/u);assert.match(await comparison.innerText(),/Oldal beállításai · tartalom/u);assert.match(await comparison.innerText(),/Dokumentum beállításai · stílus/u);
 assert.match(await comparison.innerText(),/text · Történet.*tartalom/u);
 assert.match(await comparison.innerText(),/nem ment, nem állít vissza és nem publikál/u);
 await comparison.getByText(/Vászonjelölés: zöld keret = új réteg/u).waitFor();assert.equal(await editor.locator(`#canvas .node[data-node-id="${nodeId}"]`).getAttribute('data-revision-compare-change'),'changed');assert.equal(await editor.locator(`#canvas .node[data-node-id="${addedNodeId}"]`).getAttribute('data-revision-compare-change'),'added');
 await editor.locator(`#canvas .node[data-node-id="${addedNodeId}"]`).click();await editor.waitForFunction(id=>document.querySelector(`#canvas .node[data-node-id="${id}"]`)?.dataset.revisionCompareChange==='added',addedNodeId);
 await history.getByRole('button',{name:'v3 összehasonlítása v2 mentéssel'}).click();await comparison.getByText('v3 mentés ↔ v2 mentés',{exact:true}).waitFor();assert.match(await comparison.innerText(),/Módosított rétegek \(2\)/u);
 assert.equal(await editor.locator(`#canvas .node[data-node-id="${addedNodeId}"]`).getAttribute('data-revision-compare-change'),'added');
 await history.getByRole('button',{name:'v2 összehasonlítása v1 mentéssel'}).click();await comparison.getByText('v2 mentés ↔ v1 mentés',{exact:true}).waitFor();assert.match(await comparison.innerText(),/Oldal\/dokumentum eltérések \(2\)/u);
 assert.match(await comparison.innerText(),/Vászonjelölés csak a jelenlegi piszkozat és a legfrissebb mentés összevetésénél használható/u);
 assert.equal(await editor.locator('.node[data-revision-compare-change]').count(),0,'an older pair does not mark the current Canvas as if it were the newer snapshot');
 await editor.evaluate(()=>fetch('/__test/foreign-revision?version=2'));await history.getByRole('button',{name:'v2 összehasonlítása v1 mentéssel'}).click();await comparison.getByText(/nem egyezik az aktuális fiókkal/u).waitFor();assert.doesNotMatch(await comparison.innerText(),/Oldal\/dokumentum eltérések/u);
 await editor.evaluate(()=>fetch('/__test/foreign-revision?version=0'));
 await editor.getByRole('button',{name:'A jelenlegi piszkozat összehasonlítása a publikált oldallal'}).click();await comparison.getByText('Módosított rétegek (2)',{exact:true}).waitFor();
 assert.match(await comparison.innerText(),/Publikált v1 ↔ jelenlegi piszkozat/u);assert.match(await comparison.innerText(),/text · Történet.*tartalom/u);assert.match(await comparison.innerText(),/nem ment, nem állít vissza és nem publikál/u);
 assert.deepEqual(reads,[null,'1','3','2','2','1','2','1',null],'each comparison reads only its necessary version snapshots');assert.deepEqual(writes,[],'all comparisons perform no save or publish');assert.deepEqual(published,current,'the published snapshot remains unchanged');assert.deepEqual(errors,[]);
});
