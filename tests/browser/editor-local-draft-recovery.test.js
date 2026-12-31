import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createEditorState} from '../../public/editor-v2/core/state.js';
import {createDocument,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js';
import {execute} from '../../public/editor-v2/core/commands.js';
import {LOCAL_DRAFT_PREFIX} from '../../public/editor-v2/core/local-draft-recovery.js';

test('explicit local crash recovery across reloads, tabs, revisions, users and sites; Save never publishes',async t=>{
 const fixturePage=createPage({id:'recovery-page',name:'Recovery',slug:'recovery'}),fixture=createEditorState(createDocument(fixturePage));
 execute(fixture,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:fixturePage.rootId,props:{text:'Saved original'}}});
 const pageId=fixturePage.id,nodeId=fixture.selection.primaryId,root=resolve(import.meta.dirname,'../../public');
 let saved=structuredClone(fixture.document),version=1,ownerUserId='user-a',siteId='site-a',parentPageId=null;
 const posts=[],gets=[];
 const snapshot=()=>{const document=structuredClone(saved);document.siteId=siteId;document.revision=version;document.pages[pageId].revision=version;return document};
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data))};
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:Boolean(ownerUserId),user:ownerUserId?{id:ownerUserId,displayName:'Test',role:'owner'}:null}});
  if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{paletteFavoriteTypes:[]}});
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.has('archived')?[]:[{id:pageId,slug:'recovery',title:'Recovery',content:snapshot(),revision:version,isPublished:false,parentPageId}]});
  if(url.pathname==='/api/admin/editor'){
   if(!ownerUserId)return json({ok:false,error:{code:'UNAUTHORIZED',message:'Not signed in'}},401);
   if(req.method==='GET'){
    gets.push([ownerUserId,siteId,version]);
    return json({ok:true,data:{ownerUserId,page:{id:pageId,version,document:snapshot(),parentPageId,isPublished:false},revisions:[{version,id:'r'+version}]}});
   }
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);posts.push(body);
   if(body.expectedOwnerUserId!==ownerUserId)return json({ok:false,error:{code:'EDITOR_ACCOUNT_CHANGED',message:'Account changed'}},409);
   if(body.expectedVersion!==version)return json({ok:false,error:{code:'REVISION_CONFLICT',message:'Concurrent write'}},409);
   saved=structuredClone(body.document);version++;
   return json({ok:true,data:{pageId,version,revisionId:'r'+version,ownerUserId,published:Boolean(body.publish)}});
  }
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Recovery'}});
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
 const context=await browser.newContext({viewport:{width:1366,height:900},acceptDownloads:true}),errors=[];
 const base='http://127.0.0.1:'+server.address().port+'/editor-v2/index.html';
 const setup=async()=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(10000);await p.goto(base);await ready(p);return p};
 const ready=p=>p.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
 const count=p=>p.evaluate(prefix=>Object.keys(localStorage).filter(key=>key.startsWith(prefix)).length,LOCAL_DRAFT_PREFIX);
 const waitCount=(p,n)=>p.waitForFunction(({prefix,n})=>Object.keys(localStorage).filter(key=>key.startsWith(prefix)).length===n,{prefix:LOCAL_DRAFT_PREFIX,n});
 const field=p=>p.locator('#plain-text-content');
 const openText=async p=>{await p.locator(`.node[data-node-id="${nodeId}"]`).click();if(!await p.locator('#inspectorBody').isVisible())await p.locator('#openInspector').click();await p.locator('.inspector-tabs button').nth(1).click()};
 const openRecovery=async p=>{await p.locator('.more-actions > summary').click();await p.locator('#localRecoveryButton').click();await p.waitForFunction(()=>document.querySelector('#localRecoveryDialog')?.open&&!document.querySelector('#localRecoveryStatus')?.textContent?.includes('ellenőrzése…'))};
 const closeRecovery=p=>p.locator('#closeLocalRecovery').click();
 const enable=async p=>{await openRecovery(p);await p.locator('#enableLocalRecovery').click();await p.waitForFunction(()=>document.querySelector('#localRecoveryStatus')?.textContent?.includes('Bekapcsolva'));await closeRecovery(p)};
 const reload=async p=>{await p.reload();await ready(p)};
 const a=await setup();
 await openText(a);await field(a).fill('Default must not persist');
 await a.waitForTimeout(300);assert.equal(await count(a),0);
 await reload(a);assert.match(await a.locator('.page-canvas').innerText(),/Saved original/);
 // An unavailable/full storage must preserve the in-memory draft and report
 // the storage failure, rather than silently claiming protection.
 await enable(a);await openText(a);
 await a.evaluate(prefix=>{window.originalDraftSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith(prefix))throw new DOMException('Quota hit','QuotaExceededError');return window.originalDraftSetItem.call(this,key,value)}},LOCAL_DRAFT_PREFIX);
 await field(a).fill('Quota-blocked local draft');
 await a.waitForFunction(()=>document.querySelector('#localRecoveryButton')?.title?.includes('tárhelye'));
 assert.equal(await count(a),0);assert.equal(await field(a).inputValue(),'Quota-blocked local draft');
 await a.evaluate(()=>{Storage.prototype.setItem=window.originalDraftSetItem});
 await field(a).fill('Retry after quota');await waitCount(a,1);
 await openRecovery(a);await a.locator('#disableLocalRecovery').click();await waitCount(a,0);
 assert.match(await a.locator('#localRecoveryStatus').innerText(),/leállt/);
 await closeRecovery(a);assert.match(await a.locator('.page-canvas').innerText(),/Retry after quota/,'disabling only deletes the local journal, not the current draft');
 await reload(a);await enable(a);await openText(a);await field(a).fill('Opted-in crash draft');await waitCount(a,1);
 const firstKey=await a.evaluate(prefix=>Object.keys(localStorage).find(key=>key.startsWith(prefix)),LOCAL_DRAFT_PREFIX);
 await reload(a);assert.match(await a.locator('.page-canvas').innerText(),/Saved original/,'never auto-restored');
 assert.match(await a.locator('#localRecoveryButton').textContent(),/van másolat/);
 const readsBefore=gets.length;await openRecovery(a);assert.ok(gets.length>readsBefore,'authenticated GET before offering restore');
 await a.locator('[data-local-recovery-action="restore"]').click();
 await a.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('visszaállítva'));
 assert.match(await a.locator('.page-canvas').innerText(),/Opted-in crash draft/);assert.equal(posts.length,0);
 await a.locator('#undo').click();assert.match(await a.locator('.page-canvas').innerText(),/Saved original/);
 await a.locator('#redo').click();assert.match(await a.locator('.page-canvas').innerText(),/Opted-in crash draft/);
 await a.locator('#save').click();await ready(a);assert.equal(posts.length,1);assert.equal(posts[0].publish,false);await waitCount(a,0);
 assert.equal(await a.evaluate(key=>localStorage.getItem(key),firstKey),null,'matching acknowledged restore clears only source record');

 await enable(a);await openText(a);await field(a).fill('Tab A draft');await waitCount(a,1);
 const b=await setup();await enable(b);await openText(b);await field(b).fill('Tab B independent draft');await waitCount(b,2);
 await a.locator('#save').click();await ready(a);assert.equal(posts.length,2);await waitCount(b,1);
 await reload(b);assert.match(await b.locator('.page-canvas').innerText(),/Tab A draft/);
 await openRecovery(b);assert.equal(await b.locator('[data-local-recovery-action="restore"]').isDisabled(),true,'stale server revision cannot be restored');
 const downloadPromise=b.waitForEvent('download');await b.locator('[data-local-recovery-action="export"]').click();const downloaded=await downloadPromise;assert.match(downloaded.suggestedFilename(),/^youfreely-local-draft-[a-z0-9-]+\.json$/);
 const exported=JSON.parse(await readFile(await downloaded.path(),'utf8'));assert.equal(exported.document.pages[pageId].nodes[nodeId].props.text,'Tab B independent draft');
 await b.locator('[data-local-recovery-action="discard"]').click();await waitCount(b,0);assert.equal(posts.length,2);
 await closeRecovery(b);

 // The same page id may exist on other accounts/sites; neither may enumerate
 // or restore a previously authorized draft.
 await openText(a);await field(a).fill('Private user A site A');await waitCount(a,1);
 // Switch the cookie before sending a write from the already-loaded A tab,
 // without a page reload/focus notification. Server rejects old-owner CAS.
 ownerUserId='user-b';
 const versionBeforeWrongOwner=version;
 await a.locator('#save').evaluate(button=>button.click());
 await a.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent==='Fiók megváltozott');
 assert.equal(posts.at(-1).expectedOwnerUserId,'user-a');assert.equal(version,versionBeforeWrongOwner);
 assert.equal(await count(a),1,'account-rejected write must keep A local record');
 assert.equal(await a.locator('.workspace').getAttribute('aria-hidden'),'true','the old tenant document is no longer exposed after account mismatch');
 assert.equal(await a.locator('.workspace').evaluate(el=>getComputedStyle(el).visibility),'hidden');
 assert.equal(await a.locator('#exportConflictDraft').isHidden(),true,'the second account is not offered the old tenant draft export');
 ownerUserId='user-b';await reload(b);await openRecovery(b);assert.equal(await b.locator('[data-local-recovery-action="restore"]').count(),0);
 assert.match(await b.locator('#localRecoveryRecords').innerText(),/Nincs helyi/);
 await closeRecovery(b);
 ownerUserId='user-a';siteId='site-b';await reload(b);await openRecovery(b);assert.equal(await b.locator('[data-local-recovery-action="restore"]').count(),0);await closeRecovery(b);
 assert.equal(await count(b),1,'foreign accounts and sites must not delete user A recovery');
 siteId='site-a';ownerUserId=null;await a.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await a.waitForFunction(()=>document.querySelector('#localRecoveryButton')?.disabled);
 const keyBefore=await a.evaluate(prefix=>Object.keys(localStorage).find(key=>key.startsWith(prefix)),LOCAL_DRAFT_PREFIX);
 assert.equal(await a.locator('#save').isDisabled(),true);
 await field(a).evaluate(input=>{input.value='After account logout';input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:false}))});await a.waitForTimeout(350);
 const keyAfter=await a.evaluate(prefix=>Object.keys(localStorage).find(key=>key.startsWith(prefix)),LOCAL_DRAFT_PREFIX);
 assert.equal(keyBefore,keyAfter,'logout suspends further local persistence');
 assert.equal(posts.every(body=>body.publish===false),true);assert.deepEqual(errors,[]);
});
