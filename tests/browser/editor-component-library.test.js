import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-persistent-components-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import {validateLibrarySnapshot,createPortableComponentTransfer,materializePortableComponentTransfer,createComponentCheckpoint,validateComponentCheckpoint,compareComponentCheckpoint} from '../../public/editor-v2/core/component-instances.js?v=20261205-public-parity-v1';
import {captureEditorBlock} from '../../public/editor-v2/core/editor-blocks.js?v=20261205-public-parity-v1';
import {emptyComponentFamilyRegistry,isValidComponentFamilyRegistry,componentFamilyMemberIds} from '../../public/editor-v2/core/component-families.js';
import {emptyComponentFamilySlots,resolveComponentFamilySlotPairs} from '../../public/editor-v2/core/component-family-slots.js';

const publicDir=resolve(import.meta.dirname,'../../public');
const ownerId='component-library-owner',siteId='component-library-site',pageId='component-library-page';
const json=(response,data,status=200)=>{response.writeHead(status,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(data));};
async function readJson(req){let body='';for await(const chunk of req)body+=chunk;return JSON.parse(body)}
async function staticFile(requestPath,res){const file=resolve(publicDir,'.'+requestPath);if(!file.startsWith(`${publicDir}/`))return res.writeHead(403).end();try{res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)])||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}}
async function launch(t,handle){
 const server=createServer(handle);await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 return {base:`http://127.0.0.1:${server.address().port}`,browser};
}

test('persistent component library multi-entry management, search, import/export, pinned compare/update/switch/detach, undo and page draft/public isolation in the real editor',async t=>{
 const initial=createDocument(createPage({id:pageId,name:'Komponenskönyvtár',slug:'components'}),{modern:true});initial.siteId=siteId;
 const model=createEditorState(initial),rootId=activePage(model).rootId;
 const addSection=(name,text)=>{
  execute(model,{type:'element.add',payload:{type:'section',parentId:rootId,name,authored:true}});const id=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'heading',parentId:id,name:'Cím',authored:true,props:{text}}});return {id,heading:model.selection.primaryId};
 };
 const first=addSection('Eredeti blokk','Első tartalom'),second=addSection('Második blokk','Frissített tartalom');
 let draft=structuredClone(model.document),published=structuredClone(draft),pageRevision=1;
 const entries=new Map(),apiReads=[],libraryWrites=[],pageWrites=[];
 let componentFavoriteRefs=[],componentRecentRefs=[],favoriteRevision=0,recentRevision=0;const shortcutWrites=[];
 let familyRegistry=emptyComponentFamilyRegistry(),slotRegistry=emptyComponentFamilySlots(),familyCheckpointMode=null;const familyWrites=[];
 let revisionConflict=false,restoreConflict=false,historyEnabled=false,batchCheckpointMode=null,usageTarget=null,usageVersionOverride=null;
 const historyRows=new Map();
 const remember=(entry,captureKind)=>{const rows=historyRows.get(entry.id)||[];rows.unshift({...structuredClone(entry),captureKind,recordedAt:entry.updatedAt});historyRows.set(entry.id,rows)};
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const ok=data=>json(res,{ok:true,data});const fail=(code,status)=>json(res,{ok:false,error:{code}},status);
  if(url.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:ownerId,role:'admin'}});
  if(url.pathname==='/api/admin/editor/preferences'){
   if(req.method==='PUT'){const body=await readJson(req),field=Object.hasOwn(body,'componentFavoriteRefs')?'componentFavoriteRefs':Object.hasOwn(body,'componentRecentRefs')?'componentRecentRefs':null;if(field){const rev=field==='componentFavoriteRefs'?favoriteRevision:recentRevision;if(body.ownerUserId!==ownerId||body.baseRevisions?.[field]!==rev)return fail('PREFERENCES_CONFLICT',409);if(field==='componentFavoriteRefs'){componentFavoriteRefs=structuredClone(body[field]);favoriteRevision++}else{componentRecentRefs=structuredClone(body[field]);recentRevision++}shortcutWrites.push(body)}}
   return ok({ownerUserId:ownerId,paletteFavoriteTypes:[],componentFavoriteRefs,componentRecentRefs,revisions:{paletteFavoriteTypes:0,workspace:0,layerTreeByPage:0,componentFavoriteRefs:favoriteRevision,componentRecentRefs:recentRevision}});
  }
  if(url.pathname==='/api/admin/pages')return ok(url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'components',title:'Komponenskönyvtár',content:draft,revision:pageRevision,isPublished:true,publishedRevisionId:'published'}]);
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return ok({page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:`rev-${pageRevision}`,version:pageRevision}]});
   const body=await readJson(req);pageWrites.push(body);draft=structuredClone(body.document);pageRevision++;if(body.publish)published=structuredClone(draft);return ok({pageId,version:pageRevision,revisionId:`rev-${pageRevision}`,published:body.publish});
  }
  if(url.pathname==='/api/admin/editor-components'){
   if(req.method==='GET'){
    const requestId=url.searchParams.get('id'),archived=url.searchParams.get('archived')==='1';apiReads.push({owner:url.searchParams.get('expectedOwnerId'),site:url.searchParams.get('expectedSiteId'),id:requestId,archived});
    if(url.searchParams.get('expectedOwnerId')!==ownerId||url.searchParams.get('expectedSiteId')!==siteId)return fail('COMPONENT_OWNER_CHANGED',409);
    if(url.searchParams.get('families')==='1')return ok({siteId,registry:familyRegistry});
    if(url.searchParams.get('familySlots')==='1')return ok({siteId,catalog:familyRegistry,registry:slotRegistry});
    if(requestId){const entry=entries.get(requestId);if(!entry||Boolean(entry.archivedAt)!==archived)return fail('COMPONENT_NOT_FOUND',404);
     if(url.searchParams.get('usage')==='1'){
      if(Number(url.searchParams.get('expectedRevision'))!==entry.revision)return fail('COMPONENT_REVISION_CONFLICT',409);
      const target=draft.pages[pageId].nodes[usageTarget];const pins=target?.component?.libraryId===entry.id?[{nodeId:target.id,name:target.name,revision:target.component.revision,nested:false}]:[];
      return ok({id:entry.id,siteId,currentRevision:entry.revision,archived,scannedPages:1,incompleteSnapshots:0,items:pins.length?[{pageId,title:'Komponenskönyvtár',slug:'components',archived:false,draftVersion:usageVersionOverride??pageRevision,publishedVersion:1,publishedState:'live',draft:{complete:true,items:pins},published:{complete:true,items:[]}}]:[],nextAfterPageId:null});
     }
     if(url.searchParams.get('checkpoint')==='1'){
      if(url.searchParams.has('sourceRevision')){
       if(Number(url.searchParams.get('expectedRevision'))!==entry.revision)return fail('COMPONENT_REVISION_CONFLICT',409);
       const source=(historyRows.get(requestId)||[]).find(row=>row.revision===Number(url.searchParams.get('sourceRevision')));
       if(!source)return fail('COMPONENT_HISTORY_NOT_FOUND',404);
       return ok({id:entry.id,revision:entry.revision,checkpoint:createComponentCheckpoint(source,siteId)});
      }
      if(url.searchParams.has('familyId')){
       if(familyCheckpointMode==='between-reads'){familyCheckpointMode=null;familyRegistry={...familyRegistry,revision:familyRegistry.revision+1};}
       const family=familyRegistry.families.find(f=>f.id===url.searchParams.get('familyId')),sourceId=url.searchParams.get('familySourceId'),source=entries.get(sourceId),sourceMember=family?.members.find(m=>m.componentId===sourceId),targetMember=family?.members.find(m=>m.componentId===requestId);
       if(familyRegistry.revision!==Number(url.searchParams.get('familyRevision'))||!sourceMember||!targetMember||!source||source.archivedAt!==null||source.revision!==Number(url.searchParams.get('familySourceRevision'))||entry.revision!==Number(url.searchParams.get('familyTargetRevision')))return fail('COMPONENT_FAMILIES_CONFLICT',409);
       let familySlotSelection;
       if(url.searchParams.has('familySlotRevision')){
        if(slotRegistry.revision!==Number(url.searchParams.get('familySlotRevision')))return fail('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
        const pin=Number(url.searchParams.get('familyPinnedRevision')),baseEntry=pin===source.revision?source:(historyRows.get(sourceId)||[]).find(e=>e.revision===pin&&e.archivedAt===null);
        const pairs=baseEntry?resolveComponentFamilySlotPairs(slotRegistry,familyRegistry,family.id,baseEntry,entry,siteId):[];
        if(!pairs.length)return fail('COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE',409);
        familySlotSelection={familyId:family.id,catalogRevision:familyRegistry.revision,slotRevision:slotRegistry.revision,pairs,sourceCheckpoint:createComponentCheckpoint(baseEntry,siteId)};
       }
       return ok({id:entry.id,revision:entry.revision,checkpoint:createComponentCheckpoint(entry,siteId),familySelection:{familyId:family.id,catalogRevision:familyRegistry.revision,source:{componentId:sourceId,masterRevision:source.revision,coordinates:sourceMember.coordinates},target:{componentId:entry.id,masterRevision:entry.revision,coordinates:targetMember.coordinates}},...(familySlotSelection?{familySlotSelection}:{})});
      }
      if(batchCheckpointMode==='dependency'){batchCheckpointMode=null;return fail('COMPONENT_DEPENDENCY_UNAVAILABLE',409)}
      if(batchCheckpointMode==='stale'){batchCheckpointMode=null;const newer={...entry,revision:entry.revision+1};return ok({id:entry.id,revision:newer.revision,checkpoint:createComponentCheckpoint(newer,siteId)})}
      return ok({id:entry.id,revision:entry.revision,checkpoint:createComponentCheckpoint(entry,siteId)});
     }
     if(url.searchParams.get('history')==='1'){const rows=historyRows.get(requestId)||[];return ok({id:entry.id,siteId,currentRevision:entry.revision,historyStart:rows.at(-1)?.revision??null,remainingVersions:100-rows.length-(rows.length?0:1),items:rows.map(({revision,name,updatedAt,archivedAt,captureKind,recordedAt})=>({revision,name,updatedAt,archivedAt,captureKind,recordedAt}))})}
     return ok(historyEnabled?{...entry,historyAvailable:true}:entry)}
    return ok({items:[...entries.values()].filter(e=>Boolean(e.archivedAt)===archived).map(({snapshot,...meta})=>meta)});
   }
   const body=await readJson(req);
   if(body.expectedOwnerId!==ownerId||body.expectedSiteId!==siteId)return fail('COMPONENT_OWNER_CHANGED',409);
   if(body.action==='family-registry-save'){
    if(body.expectedRevision!==familyRegistry.revision)return fail('COMPONENT_FAMILIES_CONFLICT',409);
    const candidate={version:1,revision:body.expectedRevision+1,families:body.families};if(!isValidComponentFamilyRegistry(candidate))return fail('INVALID_COMPONENT_FAMILIES',400);
    if(componentFamilyMemberIds(candidate).some(id=>!entries.has(id)||entries.get(id).archivedAt!==null))return fail('COMPONENT_FAMILY_MEMBER_UNAVAILABLE',409);
    familyRegistry=structuredClone(candidate);familyWrites.push(body);return ok({siteId,registry:familyRegistry});
   }
   libraryWrites.push(body);
   if(body.action==='create'){
    const snapshot=validateLibrarySnapshot(body.snapshot,siteId),id=crypto.randomUUID(),entry={id,name:snapshot.name,revision:1,updatedAt:'2026-12-02T18:00:00Z',archivedAt:null,snapshot};entries.set(id,entry);return ok(entry);
   }
   const entry=entries.get(body.id);if(!entry||Boolean(entry.archivedAt)!==(body.action==='restore'))return fail('COMPONENT_NOT_FOUND',404);
   if(restoreConflict&&body.action==='restore'){restoreConflict=false;entry.revision+=2;entry.archivedAt='2026-12-02T18:45:00Z';return fail('COMPONENT_REVISION_CONFLICT',409)}
   if(revisionConflict){revisionConflict=false;entry.revision++;entry.name='Másik munkamenet neve';entry.snapshot.name=entry.name;return fail('COMPONENT_REVISION_CONFLICT',409)}
   if(entry.revision!==body.expectedRevision)return fail('COMPONENT_REVISION_CONFLICT',409);
   if(body.action==='checkpoint-preview'||body.action==='checkpoint-restore'){
    const point=validateComponentCheckpoint(body.checkpoint,siteId),comparison=compareComponentCheckpoint(entry,point,siteId),previewToken='a'.repeat(64);
    if(body.action==='checkpoint-preview')return ok({id:entry.id,siteId,currentRevision:entry.revision,sourceRevision:point.sourceRevision,comparison,dependencyCounts:{media:0,forms:0},previewToken,automaticPageChanges:0});
    if(body.previewToken!==previewToken)return fail('COMPONENT_CHECKPOINT_PREVIEW_REQUIRED',409);
    entry.revision++;entry.name=point.snapshot.name;entry.snapshot=point.snapshot;return ok({...entry,restoredFromRevision:point.sourceRevision});
   }
   if(historyEnabled&&(body.action==='history-preview'||body.action==='history-restore')){
    const source=(historyRows.get(entry.id)||[]).find(row=>row.revision===body.sourceRevision);if(!source)return fail('COMPONENT_HISTORY_NOT_FOUND',404);
    const point=createComponentCheckpoint(source,siteId),comparison=compareComponentCheckpoint(entry,point,siteId),previewToken='b'.repeat(64);
    if(body.action==='history-preview')return ok({id:entry.id,siteId,currentRevision:entry.revision,sourceRevision:point.sourceRevision,sourceName:point.snapshot.name,comparison,dependencyCounts:{media:0,forms:0},previewToken,automaticPageChanges:0});
    if(body.previewToken!==previewToken)return fail('COMPONENT_CHECKPOINT_PREVIEW_REQUIRED',409);
    entry.revision++;entry.name=point.snapshot.name;entry.snapshot=point.snapshot;remember(entry,'change');return ok({...entry,historyAvailable:true,restoredFromRevision:point.sourceRevision});
   }
   if(historyEnabled&&!historyRows.has(entry.id))remember(entry,'baseline');
   entry.revision++;
   if(body.action==='rename'){entry.name=body.name;entry.snapshot.name=body.name;if(historyEnabled)remember(entry,'change');return ok(historyEnabled?{...entry,historyAvailable:true}:entry)}
   if(body.action==='update'){entry.snapshot=validateLibrarySnapshot(body.snapshot,siteId);entry.name=entry.snapshot.name;if(historyEnabled)remember(entry,'change');return ok(historyEnabled?{...entry,historyAvailable:true}:entry)}
   if(body.action==='archive'){entry.archivedAt='2026-12-02T18:30:00Z';const {snapshot,...meta}=entry;return ok(meta)}
   if(body.action==='restore'){entry.archivedAt=null;return ok(entry)}
   return fail('INVALID_COMPONENT_ACTION',400);
  }
  if(url.pathname==='/api/public/pages')return ok({id:pageId,slug:'components',title:'Komponenskönyvtár',description:'',content:published.pages[pageId]});
  if(url.pathname==='/api/public/navigation')return ok({items:[]});
  if(url.pathname==='/api/public/presentation')return ok({tokens:{}});
  if(url.pathname==='/api/integrations/twitch/connection')return ok({connected:false});
  if(url.pathname.startsWith('/api/'))return ok({});
  return staticFile(url.pathname==='/p/components'?'/visual-page.html':url.pathname,res);
 });
 const editor=await fixture.browser.newPage({viewport:{width:1366,height:900}}),viewer=await fixture.browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 editor.setDefaultTimeout(15000);viewer.setDefaultTimeout(15000);editor.on('pageerror',err=>errors.push(err.message));viewer.on('pageerror',err=>errors.push(err.message));
 const ui=editor.locator('#componentLibrary'),entryList=ui.locator('[data-library-entry-id]'),detail=ui.locator('#componentLibraryDetail'),instance=ui.locator('#componentLibraryInstance');
 const action=name=>ui.locator(`[data-library-action="${name}"]`);
 const selectedId=async()=>(await editor.locator('#selection').textContent()).replace('Kijelölés: ','').trim();
 const node=id=>editor.locator(`#canvas .node[data-node-id="${id}"]`);
 const layer=async id=>{await editor.locator('.rail-btn[data-tab="layers"]').click();await editor.locator(`#layersTree .layer-row[data-node-id="${id}"]`).click()};
 const palette=async()=>{
  await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill('');
  const toggle=editor.locator('#editorPersistentComponentLibrary .element-group-title');await toggle.waitFor();
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  await ui.waitFor({state:'visible'});
  await editor.waitForFunction(()=>document.querySelector('#componentLibrary')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[data-library-action="refresh"]')?.disabled);
 };
 const choose=async(id)=>{await ui.locator(`[data-library-entry-id="${id}"]`).click();await detail.waitFor()};
 const capture=async(name)=>{await ui.getByLabel('Új komponens neve',{exact:true}).fill(name);await action('create').click();await detail.getByRole('heading',{name,exact:true}).waitFor();return [...entries.values()].find(e=>e.name===name).id};
 const waitRevision=async n=>{await detail.getByText(new RegExp(`^${n}\\. verzió ·`)).waitFor()};
 await editor.goto(`${fixture.base}/editor-v2/index.html?pageId=${pageId}`);
 await layer(first.id);await palette();assert.equal(await entryList.count(),0);assert.match(await ui.innerText(),/Még nincs mentett komponens/);
 const master=await capture('Közösségi CTA');assert.equal(libraryWrites.length,1);assert.equal(pageWrites.length,0);
 await layer(second.id);await palette();const other=await capture('Támogató blokk');assert.equal(await entryList.count(),2);
 const shortcutMode=ui.locator('#componentLibraryShortcutMode'),favoriteButton=id=>ui.locator('[data-library-favorite-id="'+id+'"]');
 assert.equal(await favoriteButton(master).getAttribute('aria-pressed'),'false');await favoriteButton(master).click();
 await editor.waitForFunction(id=>document.querySelector('[data-library-favorite-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',master);
 assert.deepEqual(componentFavoriteRefs,[{siteId,componentId:master}]);assert.equal(shortcutWrites.length,1);assert.equal(pageWrites.length,0);assert.equal(libraryWrites.length,2);
 await shortcutMode.selectOption('favorites');assert.equal(await entryList.count(),1);assert.equal(await entryList.first().getAttribute('data-library-entry-id'),master);
 await favoriteButton(master).click();await editor.waitForFunction(()=>document.querySelectorAll('#componentLibrary [data-library-entry-id]').length===0);assert.deepEqual(componentFavoriteRefs,[]);assert.equal(await shortcutMode.evaluate(el=>document.activeElement===el),true);
 await shortcutMode.selectOption('all');await favoriteButton(master).click();await editor.waitForFunction(id=>document.querySelector('[data-library-favorite-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',master);
 await shortcutMode.selectOption('recent');assert.equal(await entryList.count(),0);assert.deepEqual(componentRecentRefs,[]);await shortcutMode.selectOption('all');
 await choose(other);assert.deepEqual(componentRecentRefs,[],'opening a component detail is not actual use');
 await shortcutMode.selectOption('name');assert.equal(await entryList.first().getAttribute('data-library-entry-id'),master);await shortcutMode.selectOption('all');
 await editor.setViewportSize({width:390,height:844});if(!await ui.isVisible()){await editor.locator('#editorMenu').click();await palette()}
 for(const control of [shortcutMode,favoriteButton(master)]){await control.waitFor({state:'visible'});const box=await control.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,'component shortcut touch control fits mobile')}
 await editor.setViewportSize({width:1366,height:900});await palette();
 // An external session increments the field revision. Stale toggle must
 // not alter the confirmed list or the component/page registry.
 favoriteRevision++;const oldShortcutWrites=shortcutWrites.length;await favoriteButton(master).click();await ui.locator('#componentLibraryShortcutStatus').filter({hasText:'Másik munkamenet'}).waitFor();
 assert.deepEqual(componentFavoriteRefs,[{siteId,componentId:master}]);assert.equal(shortcutWrites.length,oldShortcutWrites);assert.equal(await favoriteButton(master).isDisabled(),true);assert.equal(pageWrites.length,0);assert.equal(libraryWrites.length,2);


 await ui.getByLabel('Komponensek keresése',{exact:true}).fill('kozossegi');assert.equal(await entryList.count(),1);assert.match(await entryList.first().innerText(),/Közösségi CTA/);
 await ui.getByLabel('Komponensek keresése',{exact:true}).fill('nincs ilyen');assert.equal(await entryList.count(),0);assert.match(await ui.innerText(),/Nincs találat/);
 await ui.getByLabel('Komponensek keresése',{exact:true}).fill('');
 await editor.reload();await layer(rootId);await palette();assert.equal(await entryList.count(),2,'persistent entries restore from server after reload');
 assert.equal(await favoriteButton(master).getAttribute('aria-pressed'),'true');await shortcutMode.selectOption('favorites');assert.equal(await entryList.count(),1);await shortcutMode.selectOption('all');
 await choose(master);
 const originalEntry=structuredClone(entries.get(master)),variantField=ui.getByLabel('Új változat neve',{exact:true});
 const [checkpointDownload]=await Promise.all([editor.waitForEvent('download'),action('checkpoint-export').click()]);
 const checkpoint=JSON.parse(await readFile(await checkpointDownload.path(),'utf8'));assert.equal(checkpoint.format,'sanci-editor-component-checkpoint');assert.equal(checkpoint.siteId,siteId);assert.equal(checkpoint.componentId,master);assert.equal(checkpoint.sourceRevision,1);assert.deepEqual(checkpoint.snapshot,originalEntry.snapshot);
 assert.equal(await action('create').isDisabled(),true,'the page root cannot be captured as a component');
 assert.equal(await variantField.inputValue(),'Közösségi CTA – változat');
 await variantField.fill('  KOZOSSEGI CTA  ');assert.equal(await action('create-variant').isDisabled(),true);
 await variantField.fill('Tamogato blokk');assert.equal(await action('create-variant').isDisabled(),true,'known active name collision');
 await variantField.fill('Kampány CTA');await action('create-variant').click();
 await detail.getByRole('heading',{name:'Kampány CTA',exact:true}).waitFor();await waitRevision(1);
 const alternative=[...entries.values()].find(e=>e.name==='Kampány CTA').id;
 assert.notEqual(alternative,master);assert.equal(entries.get(alternative).revision,1);
 assert.deepEqual(entries.get(master),originalEntry,'the persistent source is never overwritten');
 assert.deepEqual(libraryWrites.at(-1),{action:'create',expectedOwnerId:ownerId,expectedSiteId:siteId,snapshot:{...originalEntry.snapshot,name:'Kampány CTA'}});
 assert.equal(await ui.locator(`[data-library-entry-id="${alternative}"]`).getAttribute('aria-pressed'),'true');
 assert.equal(pageWrites.length,0);
 const families=ui.locator('#componentFamilyLibrary'),familyAction=kind=>families.locator('[data-family-action="'+kind+'"]');
 const openFamilies=async()=>{if(!await families.evaluate(el=>el.open))await families.locator(':scope > summary').click();await families.locator('#componentFamilyStatus').filter({hasText:/katalógusverzió|Családkatalógus mentve/}).waitFor()};
 const familySaved=async rev=>{await families.locator('#componentFamilyStatus').filter({hasText:'Családkatalógus mentve · '+rev+'. verzió'}).waitFor()};
 const beforeFamilyWrites=libraryWrites.length;
 await openFamilies();await families.locator('#componentFamilyName').fill('CTA változatok');await families.locator('#componentFamilyNewAxis').fill('Méret');await families.locator('#componentFamilyNewValues').fill('Kicsi, Nagy');await familyAction('create').click();await familySaved(1);
 await families.locator('#componentFamilyAddAxisName').fill('Téma');await families.locator('#componentFamilyAddAxisValues').fill('Világos, Sötét');await familyAction('add-axis').click();await familySaved(2);
 const family=familyRegistry.families[0],memberSelect=families.locator('#componentFamilyMemberSelect');
 for(const [member,coord,rev] of [[master,0,3],[alternative,1,4]]){await memberSelect.selectOption(member);for(const [i,axis] of family.axes.entries())await families.locator('#componentFamilyCoordinate-'+i).selectOption(axis.values[coord].id);await familyAction('set-member').click();await familySaved(rev)}
 assert.deepEqual(familyRegistry.families[0].members.map(m=>m.componentId),[master,alternative]);assert.equal(libraryWrites.length,beforeFamilyWrites);assert.equal(pageWrites.length,0);
 await familyAction('filter').click();assert.equal(await entryList.count(),2);assert.equal(await entryList.filter({hasText:'Támogató blokk'}).count(),0);await familyAction('filter').click();assert.equal(await entryList.count(),3);
 await memberSelect.selectOption(alternative);for(const [i,axis] of family.axes.entries())await families.locator('#componentFamilyCoordinate-'+i).selectOption(axis.values[0].id);await familyAction('set-member').click();await families.locator('#componentFamilyError').filter({hasText:/duplikált/}).waitFor();assert.equal(familyWrites.length,4);
 familyRegistry={...familyRegistry,revision:5};await families.locator('#componentFamilyRename').fill('Nem menthető');await familyAction('rename').click();await families.locator('#componentFamilyError').filter({hasText:/közben változott/}).waitFor();assert.equal(familyRegistry.families[0].name,'CTA változatok');assert.equal(familyWrites.length,4);await familyAction('reload').click();await families.locator('#componentFamilyStatus').filter({hasText:'5. katalógusverzió'}).waitFor();
 await editor.setViewportSize({width:390,height:844});if(!await ui.isVisible()){await editor.locator('#editorMenu').click();await palette()}await openFamilies();const familySelect=families.locator('#componentFamilySelect');await familySelect.waitFor({state:'visible'});const familyBox=await familySelect.boundingBox();assert.ok(familyBox&&familyBox.height>=44&&familyBox.x>=0&&familyBox.x+familyBox.width<=391);await editor.setViewportSize({width:1366,height:900});await palette();await openFamilies();
 await families.locator('[data-family-member-id="'+alternative+'"]').locator('[data-family-action="open-member"]').click();await detail.getByRole('heading',{name:'Kampány CTA',exact:true}).waitFor();

 await action('insert-linked').click();const variantPinnedId=await selectedId();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 assert.match(await instance.innerText(),/Rögzített 1\. verzió/);
 await layer(rootId);await palette();await choose(master);const recentWrite=editor.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/admin/editor/preferences')&&r.request().postDataJSON()?.componentRecentRefs?.[0]?.componentId===master);await action('insert-copy').click();assert.equal((await recentWrite).status(),200);const copyId=await selectedId();assert.equal(await node(copyId).count(),1);assert.match(await node(copyId).innerText(),/Első tartalom/);
 await editor.waitForFunction(id=>document.querySelector('#componentLibraryShortcutStatus')?.textContent?.includes('Fiókhoz mentve')&&!!document.querySelector('[data-library-entry-id="'+id+'"]'),master);
 await shortcutMode.selectOption('recent');assert.equal(await entryList.first().getAttribute('data-library-entry-id'),master);assert.equal(componentRecentRefs[0].componentId,master);assert.equal(pageWrites.length,0);await shortcutMode.selectOption('all');
 await layer(rootId);await palette();if(await detail.isHidden())await choose(master);
 await action('insert-linked').click();const pinnedId=await selectedId();assert.notEqual(pinnedId,copyId);assert.match(await node(pinnedId).innerText(),/Első tartalom/);await instance.waitFor();assert.match(await instance.innerText(),/Rögzített 1\. verzió/);
 await editor.locator('#undo').click();assert.equal(await node(pinnedId).count(),0);await editor.locator('#redo').click();assert.equal(await node(pinnedId).count(),1);
 await layer(second.id);await palette();if(await detail.isHidden())await choose(master);await action('replace').click();await ui.locator('#componentLibraryConfirm').waitFor();await action('cancel').click();assert.equal(entries.get(master).revision,1);
 await action('replace').click();await action('confirm').click();await waitRevision(2);assert.equal(entries.get(master).revision,2);assert.match(await node(pinnedId).innerText(),/Első tartalom/,'master changes never auto-update a pinned instance');assert.match(await node(copyId).innerText(),/Első tartalom/);
 assert.equal(entries.get(alternative).revision,1,'an independent alternative does not follow source revision changes');assert.deepEqual(entries.get(alternative).snapshot.clipboard,originalEntry.snapshot.clipboard);assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await layer(pinnedId);await palette();if(await detail.isHidden())await action('open-instance').click();await instance.waitFor();await action('compare').click();assert.match(await instance.innerText(),/1 → könyvtári verzió: 2/);assert.match(await instance.innerText(),/Változások: Szerkezet: .*Tartalom: .*Stílus:/);assert.equal(await action('update').isEnabled(),true);
 batchCheckpointMode='dependency';await action('update').click();await action('confirm').click();
 await ui.getByRole('alert').filter({hasText:/erőforrása/}).waitFor();assert.match(await node(pinnedId).innerText(),/Első tartalom/);
 assert.equal(pageWrites.length,0);assert.equal(await action('update').isDisabled(),true);
 await action('compare').click();await action('update').click();await action('confirm').click();await node(pinnedId).getByText('Frissített tartalom',{exact:true}).waitFor();assert.match(await instance.innerText(),/Rögzített 2\. verzió/);
 assert.match(await node(copyId).innerText(),/Első tartalom/,'independent copy is not affected by another instance update');
 await editor.locator('#undo').click();assert.match(await node(pinnedId).innerText(),/Első tartalom/);await editor.locator('#redo').click();assert.match(await node(pinnedId).innerText(),/Frissített tartalom/);
 // A different stored snapshot is not the next revision of the current
 // component. The selected alternative pin can deliberately switch to it.
 const switchWritesBefore=libraryWrites.length,masterBeforeSwitch=structuredClone(entries.get(master)),alternativeBeforeSwitch=structuredClone(entries.get(alternative));
 await layer(variantPinnedId);await palette();
 const picker=ui.locator('#componentFamilyPicker'),pickerChoice=picker.locator('#componentFamilyPickerChoice'),pickerLoad=action('family-picker-load'),pickerCompare=action('family-picker-compare');
 const loadPicker=async()=>{await pickerLoad.click();await pickerChoice.waitFor({state:'visible'});assert.deepEqual(await pickerChoice.locator('option').evaluateAll(options=>options.map(o=>o.value)),['',master]);await pickerChoice.selectOption(master);};
 await loadPicker();assert.match(await picker.innerText(),/Méret: Nagy.*Téma: Sötét/s);assert.match(await pickerChoice.locator('option').nth(1).textContent(),/Méret: Kicsi.*Téma: Világos/);
 // Stale exact catalog before comparison, no fallback to the ordinary switch.
 familyRegistry={...familyRegistry,revision:familyRegistry.revision+1};await pickerCompare.click();await picker.locator('#componentFamilyPickerStatus').filter({hasText:/időközben változott/}).waitFor();assert.equal(await action('switch-alternative').isDisabled(),true);
 assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await loadPicker();familyCheckpointMode='between-reads';await pickerCompare.click();await picker.locator('#componentFamilyPickerStatus').filter({hasText:/időközben változott/}).waitFor();assert.equal(await action('switch-alternative').isDisabled(),true);
 await loadPicker();await pickerCompare.click();await action('switch-alternative').waitFor({state:'visible'});await editor.waitForFunction(()=>!document.querySelector('[data-library-action="switch-alternative"]').disabled);assert.equal(await action('compare-alternative').isHidden(),true);
 await action('switch-alternative').click();familyRegistry={...familyRegistry,revision:familyRegistry.revision+1};await action('confirm').click();await picker.locator('#componentFamilyPickerStatus').filter({hasText:/időközben változott/}).waitFor();assert.equal(await action('switch-alternative').isDisabled(),true);assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await loadPicker();await editor.setViewportSize({width:390,height:844});if(!await ui.isVisible()){await editor.locator('#editorMenu').click();await palette()}await pickerChoice.waitFor({state:'visible'});const pickerRect=await pickerChoice.boundingBox();assert.ok(pickerRect&&pickerRect.height>=44&&pickerRect.x>=0&&pickerRect.x+pickerRect.width<=391);
 await editor.setViewportSize({width:1366,height:900});await palette();if(!await pickerChoice.isVisible())await loadPicker();await pickerChoice.selectOption(master);await pickerCompare.click();await editor.waitForFunction(()=>!document.querySelector('[data-library-action="switch-alternative"]').disabled);await action('switch-alternative').click();await action('confirm').click();
 await node(variantPinnedId).getByText('Frissített tartalom',{exact:true}).waitFor();assert.equal(pageWrites.length,0);assert.equal(libraryWrites.length,switchWritesBefore);
 await editor.locator('#undo').click();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);await editor.locator('#redo').click();assert.match(await node(variantPinnedId).innerText(),/Frissített tartalom/);await editor.locator('#undo').click();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 // C2: family declares exact same-type text fields from independent source
 // and target snapshots; preserve local text by explicit dirty switch.
 const bindSlot=id=>{const e=entries.get(id),n=Object.values(e.snapshot.clipboard.nodes).find(n=>n.type==='heading');return {componentId:id,masterRevision:e.revision,nodeId:n.id,nodeType:'heading',field:'text'}};
 slotRegistry={version:1,revision:1,families:[{familyId:familyRegistry.families[0].id,slots:[{id:crypto.randomUUID(),name:'Saját cím',kind:'plain-text',bindings:[bindSlot(alternative),bindSlot(master)]}]}]};
 const variantHeading=await node(variantPinnedId).locator('.node[data-public-heading]').getAttribute('data-node-id');
 await layer(variantHeading);if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Saját variáns cím');
 await layer(variantPinnedId);await palette();await loadPicker();await pickerCompare.click();await editor.waitForFunction(()=>!document.querySelector('[data-library-action="switch-alternative"]').disabled).catch(async e=>{throw Error(await picker.innerText()+' | '+await instance.innerText()+' | '+await ui.getByRole('alert').allTextContents()+' | '+e.message)});assert.match(await instance.innerText(),/Megőrzött saját szöveghelyek: Saját cím = Saját variáns cím/);
 await action('switch-alternative').click();slotRegistry={...slotRegistry,revision:2};await action('confirm').click();await picker.locator('#componentFamilyPickerStatus').filter({hasText:/időközben változott/}).waitFor();assert.equal(await action('switch-alternative').isDisabled(),true);assert.match(await node(variantPinnedId).innerText(),/Saját variáns cím/);
 await loadPicker();await pickerCompare.click();await editor.waitForFunction(()=>!document.querySelector('[data-library-action="switch-alternative"]').disabled);await action('switch-alternative').click();await action('confirm').click();await editor.waitForFunction(()=>document.querySelector('#componentLibrary')?.getAttribute('aria-busy')==='false');
 assert.match(await node(variantPinnedId).innerText(),/Saját variáns cím/);assert.match(await instance.innerText(),/Rögzített 2\. verzió.*helyben módosítva/s);
 await action('open-instance').click();await detail.getByRole('heading',{name:'Közösségi CTA',exact:true}).waitFor();
 assert.equal(pageWrites.length,0);assert.equal(libraryWrites.length,switchWritesBefore);
 await editor.locator('#undo').click();assert.match(await node(variantPinnedId).innerText(),/Saját variáns cím/);await editor.locator('#redo').click();assert.match(await node(variantPinnedId).innerText(),/Saját variáns cím/);await editor.locator('#undo').click();await editor.locator('#undo').click();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await layer(variantPinnedId);await palette();await openFamilies();await families.locator('[data-family-member-id="'+master+'"]').locator('[data-family-action="open-member"]').click();await detail.getByRole('heading',{name:'Közösségi CTA',exact:true}).waitFor();
 assert.equal(await action('update').isDisabled(),true);assert.equal(await action('switch-alternative').isDisabled(),true,'comparison required before switching');
 await action('compare-alternative').click();assert.match(await instance.innerText(),/másik komponens: Közösségi CTA \(2\. verzió\)/);assert.match(await instance.innerText(),/Tartalom: módosult/);
 assert.equal(await action('switch-alternative').isEnabled(),true);
 await action('switch-alternative').click();assert.match(await ui.locator('#componentLibraryConfirm').innerText(),/helye megmarad.*Save \/ Publish/s);
 await action('cancel').click();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await action('switch-alternative').click();await choose(alternative);assert.equal(await ui.locator('#componentLibraryConfirm').isHidden(),true,'target change invalidates confirmation');
 await choose(master);assert.equal(await action('switch-alternative').isDisabled(),true,'new detail requires a fresh comparison');
 batchCheckpointMode='stale';await action('compare-alternative').click();await action('switch-alternative').click();await action('confirm').click();
 await ui.getByRole('alert').filter({hasText:/időközben változott/}).waitFor();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 assert.equal(pageWrites.length,0);assert.equal(await action('switch-alternative').isDisabled(),true);
 await action('compare-alternative').click();await action('switch-alternative').click();await action('confirm').click();
 await node(variantPinnedId).getByText('Frissített tartalom',{exact:true}).waitFor();assert.equal(await selectedId(),variantPinnedId);assert.match(await instance.innerText(),/Rögzített 2\. verzió/);
 assert.match(await node(pinnedId).innerText(),/Frissített tartalom/);assert.match(await node(copyId).innerText(),/Első tartalom/);
 assert.deepEqual(entries.get(master),masterBeforeSwitch);assert.deepEqual(entries.get(alternative),alternativeBeforeSwitch);assert.equal(libraryWrites.length,switchWritesBefore);assert.equal(pageWrites.length,0);
 await editor.locator('#undo').click();assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);assert.match(await instance.innerText(),/Rögzített 1\. verzió/);
 await editor.locator('#redo').click();assert.match(await node(variantPinnedId).innerText(),/Frissített tartalom/);assert.match(await instance.innerText(),/Rögzített 2\. verzió/);
 // Switching to an independent definition at revision 1 is valid even when
 // the current pin is at revision 2; retain this choice for Save/Publish.
 await choose(alternative);await action('compare-alternative').click();await action('switch-alternative').click();await action('confirm').click();
 await node(variantPinnedId).getByText('Első tartalom',{exact:true}).waitFor();assert.match(await instance.innerText(),/Rögzített 1\. verzió/);
 await layer(pinnedId);await palette();await choose(master);
 // Archived master is not insertable; inspect the retained tree and restore
 // it as a new master revision without modifying the already pinned page.
 await action('archive').click();await action('confirm').click();
 await ui.locator(`[data-library-entry-id="${master}"]`).waitFor({state:'detached'});
 assert.equal(entries.get(master).revision,3);assert.match(await instance.innerText(),/Rögzített 2\. verzió/);assert.match(await node(pinnedId).innerText(),/Frissített tartalom/);
 await action('view-archived').click();await choose(master);await waitRevision(3);
 assert.equal(await action('view-archived').getAttribute('aria-pressed'),'true');assert.equal(await action('insert-linked').isHidden(),true);assert.equal(await action('update').isDisabled(),true);
 assert.equal(await action('create-variant').isHidden(),true,'archived definitions cannot be copied as active alternatives');
 assert.match(await instance.innerText(),/forráskomponens archivált/);
 await layer(variantPinnedId);await palette();if(await detail.isHidden())await choose(master);assert.equal(await action('compare-alternative').isDisabled(),true,'archived alternatives cannot be switched to');assert.equal(await action('switch-alternative').isDisabled(),true);
 await layer(pinnedId);await palette();if(await detail.isHidden())await choose(master);
 await detail.getByText('Mentett szerkezet (csak olvasás)',{exact:true}).click();
 assert.equal(await detail.getByRole('list',{name:'Mentett komponens rétegei'}).locator('li').count(),2);
 assert.match(await detail.getByRole('list',{name:'Mentett komponens rétegei'}).innerText(),/section.*1\. szint[\s\S]*heading.*2\. szint/);
 await action('restore').click();await action('cancel').click();assert.equal(entries.get(master).revision,3);
 restoreConflict=true;await action('restore').click();await action('confirm').click();
 await ui.getByRole('alert').filter({hasText:/időközben változott/}).waitFor();await waitRevision(5);
 assert.equal(entries.get(master).archivedAt,'2026-12-02T18:45:00Z','a stale restore is not silently replayed');
 await action('restore').click();await action('confirm').click();await ui.locator(`[data-library-entry-id="${master}"]`).waitFor({state:'detached'});
 assert.equal(entries.get(master).revision,6);assert.equal(entries.get(master).archivedAt,null);
 assert.equal(pageWrites.length,0);assert.match(await instance.innerText(),/Rögzített 2\. verzió/);
 await action('view-active').click();await choose(master);await waitRevision(6);
 assert.match(await node(pinnedId).innerText(),/Frissített tartalom/);assert.match(await node(copyId).innerText(),/Első tartalom/);
 // Prepare another revision by changing the master, then make a local instance
 // edit and verify refresh cannot overwrite the local modification.
 await layer(first.id);await palette();if(await detail.isHidden())await choose(master);await action('replace').click();await action('confirm').click();await waitRevision(7);
 const pinnedHeading=await node(pinnedId).locator('.node[data-content-type="heading"]').first().getAttribute('data-node-id');
 await layer(pinnedHeading);if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Helyben átírt szöveg');
 await layer(pinnedId);await palette();if(await detail.isHidden())await action('open-instance').click();await action('compare').click();await editor.waitForFunction(()=>document.querySelector('#componentLibrary')?.getAttribute('aria-busy')==='false');assert.match(await instance.innerText(),/helyben módosítva/i);assert.equal(await action('update').isDisabled(),true,'refresh cannot discard local edits');assert.equal(await action('switch-alternative').isDisabled(),true,'ordinary switch cannot overwrite local edits');
 await choose(alternative);await action('compare-alternative').click();assert.equal(await action('switch-alternative').isDisabled(),true,'switch cannot discard local edits');assert.match(await instance.innerText(),/helyi módosítás/);
 await action('detach').click();await action('confirm').click();assert.equal(await instance.isHidden(),true);assert.match(await node(pinnedId).innerText(),/Helyben átírt szöveg/);await editor.locator('#undo').click();assert.match(await instance.innerText(),/Rögzített 2\. verzió/);await editor.locator('#redo').click();assert.equal(await instance.isHidden(),true);
 // Name collision handling uses optimistic revision, refreshes the newer master
 // without silently replaying the rejected change, and preserves local page.
 await choose(master);revisionConflict=true;await ui.getByLabel('Komponens átnevezése',{exact:true}).fill('Átnevezett CTA');await action('rename').click();await ui.getByRole('alert').filter({hasText:/időközben változott/}).waitFor();await detail.getByRole('heading',{name:'Másik munkamenet neve'}).waitFor();
 await ui.getByLabel('Komponens átnevezése',{exact:true}).fill('Átnevezett CTA');await action('rename').click();await detail.getByRole('heading',{name:'Átnevezett CTA'}).waitFor();assert.equal(entries.get(master).name,'Átnevezett CTA');assert.equal(pageWrites.length,0);
 const [download]=await Promise.all([editor.waitForEvent('download'),action('export').click()]);const exported=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(exported.clipboard.siteId,siteId);assert.equal(exported.name,'Átnevezett CTA');
 const crossSite=structuredClone(exported);crossSite.clipboard.siteId='foreign-site';
 await ui.getByLabel('Komponens JSON-fájl',{exact:true}).setInputFiles({name:'foreign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(crossSite))});await ui.getByRole('alert').waitFor();assert.equal(await action('import').isDisabled(),true,'foreign-site file rejected before POST');
 exported.name='Importált példány';await ui.getByLabel('Komponens JSON-fájl',{exact:true}).setInputFiles({name:'same-site.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});await action('import').click();await detail.getByRole('heading',{name:'Importált példány'}).waitFor();assert.equal(await entryList.count(),4);
 // Restore a prior local checkpoint to the same master identity, after an
 // explicit read-only comparison. Foreign files and stale detail cannot write.
 await choose(master);const beforeRollback=structuredClone(entries.get(master)),beforeRollbackWrites=libraryWrites.length,beforeRollbackPublished=JSON.stringify(published),beforeRollbackDraft=JSON.stringify(draft);
 const checkpointFile=ui.getByLabel('Komponens mentési pont JSON-fájl',{exact:true});
 await checkpointFile.setInputFiles({name:'foreign-checkpoint.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...checkpoint,siteId:'foreign-site'}))});
 await ui.getByRole('alert').waitFor();assert.equal(await action('checkpoint-preview').isDisabled(),true);assert.equal(libraryWrites.length,beforeRollbackWrites);
 const validCheckpointFile={name:'checkpoint.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(checkpoint))};
 await checkpointFile.setInputFiles(validCheckpointFile);await action('checkpoint-preview').click();await ui.locator('#componentLibraryCheckpointSummary').filter({hasText:/Automatikusan módosított oldal vagy rögzített példány: 0/}).waitFor();
 assert.equal(libraryWrites.at(-1).action,'checkpoint-preview');assert.deepEqual(entries.get(master),beforeRollback);assert.equal(await action('checkpoint-restore').isEnabled(),true);
 await action('checkpoint-restore').click();await action('cancel').click();assert.deepEqual(entries.get(master),beforeRollback);
 await action('checkpoint-restore').click();await choose(alternative);assert.equal(await ui.locator('#componentLibraryConfirm').isHidden(),true);assert.equal(await action('checkpoint-restore').isDisabled(),true);
 await choose(master);await checkpointFile.setInputFiles(validCheckpointFile);await action('checkpoint-preview').click();await action('checkpoint-restore').click();await action('confirm').click();await waitRevision(beforeRollback.revision+1);
 assert.equal(libraryWrites.at(-1).action,'checkpoint-restore');assert.equal(libraryWrites.at(-1).expectedRevision,beforeRollback.revision);assert.equal(entries.get(master).revision,beforeRollback.revision+1);assert.deepEqual(entries.get(master).snapshot,originalEntry.snapshot);
 assert.equal(JSON.stringify(published),beforeRollbackPublished);assert.equal(JSON.stringify(draft),beforeRollbackDraft);assert.equal(pageWrites.length,0);assert.match(await node(pinnedId).innerText(),/Helyben átírt szöveg/);assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 await choose(other);await action('archive').click();await action('cancel').click();assert.equal(entries.get(other).archivedAt,null);await action('archive').click();await action('confirm').click();await ui.locator(`[data-library-entry-id="${other}"]`).waitFor({state:'detached'});assert.ok(entries.get(other).archivedAt);assert.equal(await entryList.count(),3);
 // Automatic history is unavailable before the marker, then starts with a
 // baseline on the next change, never inventing earlier revisions. A preview
 // cannot automatically modify a page, a detached copy or a pinned instance.
 await choose(master);assert.equal(await action('history-load').isDisabled(),true);
 historyEnabled=true;await choose(alternative);await choose(master);
 const baseline=structuredClone(entries.get(master)),beforeHistoryDraft=JSON.stringify(draft),beforeHistoryPublished=JSON.stringify(published);
 await action('history-load').click();await ui.locator('#componentLibraryHistoryHint').filter({hasText:/aktiválás előtti/}).waitFor();
 assert.equal(await action('history-restore').isDisabled(),true);
 await ui.getByLabel('Komponens átnevezése',{exact:true}).fill('Automatikus verzióelőzmény');await action('rename').click();await waitRevision(baseline.revision+1);
 await action('history-load').click();await ui.locator('#componentLibraryHistoryHint').filter({hasText:/Rögzített verziók:/}).waitFor();
 await ui.getByLabel('Korábbi rögzített verzió',{exact:true}).selectOption(String(baseline.revision));assert.equal(await action('history-restore').isDisabled(),true);
 const writesBeforeHistoryExport=libraryWrites.length;
 const [historyDownload]=await Promise.all([editor.waitForEvent('download'),action('history-export').click()]);
 const exportedHistory=JSON.parse(await readFile(await historyDownload.path(),'utf8'));
 assert.deepEqual(exportedHistory,createComponentCheckpoint(baseline,siteId));assert.equal(libraryWrites.length,writesBeforeHistoryExport);
 await action('history-preview').click();await ui.locator('#componentLibraryHistorySummary').filter({hasText:/Automatikusan módosított oldal vagy rögzített példány: 0/}).waitFor();
 assert.equal(libraryWrites.at(-1).action,'history-preview');assert.equal(entries.get(master).revision,baseline.revision+1);
 await action('history-restore').click();await action('cancel').click();assert.equal(entries.get(master).revision,baseline.revision+1);
 await action('history-restore').click();await choose(alternative);assert.equal(await ui.locator('#componentLibraryConfirm').isHidden(),true);assert.equal(await action('history-restore').isDisabled(),true);
 await choose(master);await action('history-load').click();await ui.getByLabel('Korábbi rögzített verzió',{exact:true}).selectOption(String(baseline.revision));await action('history-preview').click();await action('history-restore').click();await action('confirm').click();await waitRevision(baseline.revision+2);
 assert.equal(libraryWrites.at(-1).action,'history-restore');assert.equal(libraryWrites.at(-1).sourceRevision,baseline.revision);assert.equal(libraryWrites.at(-1).expectedRevision,baseline.revision+1);
 assert.deepEqual(entries.get(master).snapshot,baseline.snapshot);assert.equal(historyRows.get(master).length,3);assert.equal(JSON.stringify(draft),beforeHistoryDraft);assert.equal(JSON.stringify(published),beforeHistoryPublished);
 assert.match(await node(pinnedId).innerText(),/Helyben átírt szöveg/);assert.match(await node(variantPinnedId).innerText(),/Első tartalom/);
 // Two different wrappers pinned to this master can refresh together only
 // after the exact target is re-fetched with the existing server dependency
 // check. Cancellation, stale responses, dependency loss and unrelated pins
 // must never partially modify the page or create a history action.
 const insertBatchPin=async()=>{await layer(rootId);await palette();await choose(master);await action('insert-linked').click();return selectedId()};
 // A newly mapped pin with a real historical baseline retains a local text
 // override when a non-conflicting master property changes, in one Undo step.
 const mergePin=await insertBatchPin(),mergeBaseRevision=entries.get(master).revision;
 const mergeHeading=await node(mergePin).locator('.node[data-content-type="heading"]').first().getAttribute('data-node-id');
 await layer(mergeHeading);if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Megőrzött helyi felülírás');
 await layer(mergePin);await palette();await choose(master);
 await ui.getByLabel('Komponens átnevezése',{exact:true}).fill('Mester új neve');await action('rename').click();await waitRevision(mergeBaseRevision+1);
 // The local text edit also sets the authored contentVersion marker, so the
 // merge preview accurately reports both retained model fields.
 await action('compare').click();await instance.getByText(/Megőrzött helyi mezők: 2/).waitFor();assert.equal(await action('update').isEnabled(),true);
 assert.equal(pageWrites.length,0);const mergeWrites=libraryWrites.length;
 await action('update').click();await action('confirm').click();await instance.getByText(new RegExp(`Rögzített ${mergeBaseRevision+1}\\. verzió`)).waitFor();
 assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);assert.equal(libraryWrites.length,mergeWrites);assert.equal(pageWrites.length,0);
 await editor.locator('#undo').click();assert.match(await instance.innerText(),new RegExp(`Rögzített ${mergeBaseRevision}\\. verzió`));assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);
 await editor.locator('#redo').click();assert.match(await instance.innerText(),new RegExp(`Rögzített ${mergeBaseRevision+1}\\. verzió`));assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);
 const pinnedChildIdsBeforeStructuralUpdate=await node(mergePin).locator('.node').evaluateAll(elements=>elements.map(element=>element.dataset.nodeId));
 // Add a source layer in the real canvas and recapture that *same* master.
 // Historic source IDs are stable; the existing dirty pin keeps its local
 // heading ID/text and acquires exactly one new child in a single Undo step.
 await layer(first.id);await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill('szoveg');
 await editor.locator('#elementList [data-palette-add-type="text"]').click();const newMasterChild=await selectedId();
 await node(first.id).locator(`.node[data-node-id="${newMasterChild}"]`).waitFor();
 await layer(first.id);await palette();await choose(master);await action('replace').click();await action('confirm').click();await waitRevision(mergeBaseRevision+2);
 await layer(mergePin);await palette();await choose(master);await action('compare').click();
 await instance.getByText(/Mester szerkezeti változásai: 1 új, 0 törölt/).waitFor();assert.equal(await action('update').isEnabled(),true);
 const structuralWrites=libraryWrites.length;await action('update').click();await action('confirm').click();
 await instance.getByText(new RegExp(`Rögzített ${mergeBaseRevision+2}\\. verzió`)).waitFor();
 const pinnedChildIdsAfterStructuralUpdate=await node(mergePin).locator('.node').evaluateAll(elements=>elements.map(element=>element.dataset.nodeId));
 const addedPinnedChildIds=pinnedChildIdsAfterStructuralUpdate.filter(id=>!pinnedChildIdsBeforeStructuralUpdate.includes(id));assert.equal(addedPinnedChildIds.length,1);
 // This ordinary text node is intentionally not authored content and has no
 // data-content-type attribute; assert its actual renderer type instead.
 const newPinnedChild=addedPinnedChildIds[0];await node(newPinnedChild).waitFor();assert.equal(await node(newPinnedChild).locator('.node-head small').textContent(),'text');
 assert.notEqual(newPinnedChild,newMasterChild);assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);assert.equal(libraryWrites.length,structuralWrites);assert.equal(pageWrites.length,0);
 await editor.locator('#undo').click();assert.equal(await node(newPinnedChild).count(),0);assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);
 await editor.locator('#redo').click();await node(newPinnedChild).waitFor();assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);assert.equal(pageWrites.length,0);
 // A retained field changed both locally and in the same historical
 // master. A fresh comparison requires a deliberate per-field decision;
 // cancellation and preview are read-only, and confirmed refresh is local.
 await layer(first.heading);if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Mester új címe');
 await layer(first.id);await palette();await choose(master);await action('replace').click();await action('confirm').click();await waitRevision(mergeBaseRevision+3);
 await layer(mergePin);await palette();await choose(master);await action('compare').click();
 const conflictBox=ui.locator('#componentLibraryConflictChoices');await conflictBox.waitFor();
 assert.match(await conflictBox.innerText(),/Megőrzött helyi felülírás/);assert.match(await conflictBox.innerText(),/Mester új címe/);
 assert.equal(await action('update').isDisabled(),true);assert.equal(await action('resolve-conflicts').isDisabled(),true);
 const conflictChoices=conflictBox.getByLabel(/^Ütközés \d+ feloldása$/);assert.equal(await conflictChoices.count(),2);
 for(let index=0;index<await conflictChoices.count();index++)await conflictChoices.nth(index).selectOption('local');
 await action('resolve-conflicts').click();assert.equal(await action('update').isEnabled(),true);
 await instance.getByText(/Kifejezett választások: 2 helyi és 0 mesterérték/).waitFor();
 await action('update').click();await action('cancel').click();assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);assert.equal(pageWrites.length,0);
 await action('compare').click();await conflictBox.waitFor();assert.equal(await conflictChoices.count(),2);
 for(let index=0;index<await conflictChoices.count();index++)assert.equal(await conflictChoices.nth(index).inputValue(),'','new comparison never reuses a previous decision');
 for(let index=0;index<await conflictChoices.count();index++)await conflictChoices.nth(index).selectOption('master');
 await action('resolve-conflicts').click();
 await instance.getByText(/Kifejezett választások: 0 helyi és 2 mesterérték/).waitFor();assert.equal(await action('update').isEnabled(),true);
 const conflictWrites=libraryWrites.length;await action('update').click();await action('confirm').click();
 await node(mergeHeading).filter({hasText:'Mester új címe'}).waitFor();assert.match(await instance.innerText(),new RegExp(`Rögzített ${mergeBaseRevision+3}\\. verzió`));
 assert.equal(await node(newPinnedChild).count(),1);assert.equal(libraryWrites.length,conflictWrites);assert.equal(pageWrites.length,0);
 await editor.locator('#undo').click();assert.match(await node(mergeHeading).innerText(),/Megőrzött helyi felülírás/);
 await editor.locator('#redo').click();assert.match(await node(mergeHeading).innerText(),/Mester új címe/);
 const batchA=await insertBatchPin(),batchB=await insertBatchPin(),unselectedBatchPin=await insertBatchPin(),batchOldRevision=entries.get(master).revision;
 await layer(second.id);await palette();await choose(master);await action('replace').click();await action('confirm').click();await waitRevision(batchOldRevision+1);
 const batchSelected=async()=>{await layer(batchA);await editor.locator(`#layersTree .layer-row[data-node-id="${batchB}"]`).click({modifiers:['Control']});assert.equal(await editor.locator(`#layersTree .layer-row[data-node-id="${batchA}"]`).getAttribute('aria-selected'),'true');assert.equal(await editor.locator(`#layersTree .layer-row[data-node-id="${batchB}"]`).getAttribute('aria-selected'),'true');await palette();await choose(master);await ui.locator('#componentLibraryBatch').waitFor();};
 await batchSelected();assert.equal(await action('batch-refresh').isDisabled(),true);
 await action('batch-preview').click();await ui.locator('#componentLibraryBatchReport').filter({hasText:/Frissíthető/}).waitFor();assert.equal(await ui.locator('#componentLibraryBatchReport li').count(),2);
 const assertOldBatch=async()=>{for(const id of [batchA,batchB,unselectedBatchPin])assert.match(await node(id).innerText(),/Mester új címe/)};
 await action('batch-refresh').click();await action('cancel').click();await assertOldBatch();
 batchCheckpointMode='dependency';await action('batch-refresh').click();await action('confirm').click();await ui.getByRole('alert').filter({hasText:/erőforrása.*nem érhető el/}).waitFor();await assertOldBatch();assert.equal(await action('batch-refresh').isDisabled(),true);
 await action('batch-preview').click();batchCheckpointMode='stale';await action('batch-refresh').click();await action('confirm').click();await ui.getByRole('alert').filter({hasText:/időközben változott/}).waitFor();await assertOldBatch();
 await action('batch-preview').click();await action('batch-refresh').click();const libraryWritesBeforeBatch=libraryWrites.length;await action('confirm').click();
 for(const id of [batchA,batchB])await node(id).getByText('Frissített tartalom',{exact:true}).waitFor();assert.match(await node(unselectedBatchPin).innerText(),/Mester új címe/);
 assert.equal(libraryWrites.length,libraryWritesBeforeBatch,'batch refresh fetches an authoritative checkpoint but never mutates the library master');
 await editor.locator('#undo').click();await assertOldBatch();await editor.locator('#redo').click();for(const id of [batchA,batchB])await node(id).getByText('Frissített tartalom',{exact:true}).waitFor();
 assert.equal(pageWrites.length,0,'library mutations, insertions, updates, detach and Undo/Redo never Save or Publish implicitly');
 assert.ok(apiReads.every(r=>r.owner===ownerId&&r.site===siteId));assert.ok(libraryWrites.every(r=>r.expectedOwnerId===ownerId&&r.expectedSiteId===siteId));
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 assert.equal(pageWrites.length,1);assert.equal(pageWrites[0].publish,false);assert.equal(draft.pages[pageId].nodes[pinnedId].component,null);assert.equal(published.pages[pageId].nodes[pinnedId],undefined);
 assert.equal(draft.pages[pageId].nodes[mergeHeading].props.text,'Mester új címe');assert.equal(draft.pages[pageId].nodes[mergePin].component.revision,mergeBaseRevision+3);
 assert.equal(draft.pages[pageId].nodes[batchA].component.revision,batchOldRevision+1);assert.equal(draft.pages[pageId].nodes[batchB].component.revision,batchOldRevision+1);assert.equal(draft.pages[pageId].nodes[unselectedBatchPin].component.revision,batchOldRevision);
 assert.equal(draft.pages[pageId].nodes[variantPinnedId].component.libraryId,alternative);assert.equal(draft.pages[pageId].nodes[variantPinnedId].component.revision,1);assert.equal(published.pages[pageId].nodes[variantPinnedId],undefined);
 // A report points to the exact saved pin; it must never change selection
 // for a stale page version or write the page/library as a side effect.
 usageTarget=batchA;usageVersionOverride=pageRevision-1;const writesBeforeUsage=libraryWrites.length;
 await layer(rootId);await palette();await choose(master);
 await action('usage-load').click();await action('usage-navigate').waitFor();await action('usage-navigate').click();
 await ui.locator('#componentLibraryUsage').getByRole('alert').filter({hasText:/mentett réteg már nem azonos/}).waitFor();assert.equal(await selectedId(),rootId);
 usageVersionOverride=null;await action('usage-load').click();await action('usage-navigate').waitFor();await action('usage-navigate').click();
 await editor.waitForFunction(id=>document.querySelector('#selection')?.textContent?.trim()===`Kijelölés: ${id}`,batchA);
 assert.equal(pageWrites.length,1);assert.equal(libraryWrites.length,writesBeforeUsage);
 await viewer.goto(`${fixture.base}/p/components`);assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${pinnedId}"]`).count(),0);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');await viewer.reload();await viewer.locator(`.visual-editor-node[data-node-id="${pinnedId}"]`).waitFor();assert.match(await viewer.locator(`.visual-editor-node[data-node-id="${pinnedId}"]`).innerText(),/Helyben átírt szöveg/);
 assert.match(await viewer.locator(`.visual-editor-node[data-node-id="${variantPinnedId}"]`).innerText(),/Első tartalom/);
 assert.match(await viewer.locator(`.visual-editor-node[data-node-id="${mergeHeading}"]`).innerText(),/Mester új címe/);
 assert.deepEqual(errors,[]);
});

test('component library discards stale account/site/list/detail responses, blocks owner mismatch and disables mutations on unavailable list',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css?v=20261222-res013-font-registry-v3"><div id="host"></div><script type="module">
    import {createComponentLibrary} from '/editor-v2/ui/component-library.js?v=20261205-public-parity-v1';
    window.ctx={ownerId:'owner-A',siteId:'site-A',pageId:'page-A',selection:{id:'node',name:'A'},canCapture:true,canInsert:true};
    window.requests=[];window.captureCalls=0;window.switchCalls=[];
    window.controller=createComponentLibrary({getContext:()=>window.ctx,onCapture:()=>{window.captureCalls++;return {}},onCompareAlternative:entry=>({canSwitch:window.ctx.selection.instance.canRefresh,expectation:{siteId:window.ctx.siteId,pageId:window.ctx.pageId,nodeId:window.ctx.selection.id,libraryId:window.ctx.selection.instance.libraryId,revision:window.ctx.selection.instance.revision,baseline:window.ctx.selection.instance.baseline,targetLibraryId:entry.id,targetRevision:entry.revision,targetSnapshot:JSON.stringify(entry.snapshot)}}),onSwitch:(entry,expectedSource)=>{window.switchCalls.push({entryId:entry.id,expectedSource});return true},fetcher:(url,opts)=>new Promise(resolve=>window.requests.push({url,opts,resolve}))});
    document.querySelector('#host').append(window.controller.element);window.controller.show();
    window.respond=(index,data,status=200)=>window.requests[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }
  return staticFile(url.pathname,res);
 });
 const page=await fixture.browser.newPage({viewport:{width:320,height:900},isMobile:true,hasTouch:true});await page.goto(`${fixture.base}/fixture`);
 await page.waitForFunction(()=>window.requests?.length===1);
 const item=(id,name)=>({id,name,revision:1,updatedAt:'2026-12-02',archivedAt:null});
 const firstId='11111111-1111-4111-8111-111111111111',secondId='22222222-2222-4222-8222-222222222222',thirdId='33333333-3333-4333-8333-333333333333';
 await page.evaluate(()=>{window.ctx={...window.ctx,ownerId:'owner-B',siteId:'site-B',pageId:'page-B'};window.controller.refreshContext()});
 await page.waitForFunction(()=>window.requests?.length===2);
 await page.evaluate(data=>window.respond(1,{ok:true,data:{items:data}}),[item(secondId,'Biztonságos B'),item(thirdId,'Másik B')]);
 await page.locator(`[data-library-entry-id="${secondId}"]`).waitFor();
 await page.evaluate(data=>window.respond(0,{ok:true,data:{items:[data]}}),item(firstId,'Régi A'));
 assert.equal(await page.locator(`[data-library-entry-id="${firstId}"]`).count(),0,'late old-scope data cannot reach current list');
 const guarded=await page.evaluate(()=>window.requests.map(r=>new URL(r.url,location.origin).searchParams.toString()));assert.deepEqual(guarded,['expectedOwnerId=owner-A&expectedSiteId=site-A','expectedOwnerId=owner-B&expectedSiteId=site-B']);
 await page.locator(`[data-library-entry-id="${secondId}"]`).click();await page.waitForFunction(()=>window.requests.length===3);
 await page.locator(`[data-library-entry-id="${thirdId}"]`).click();await page.waitForFunction(()=>window.requests.length===4);
 await page.evaluate(()=>window.respond(3,{ok:false,error:{code:'COMPONENT_NOT_FOUND'}},404));await page.getByRole('alert').filter({hasText:/nem található/}).waitFor();
 await page.evaluate(()=>window.respond(2,{ok:false,error:{code:'COMPONENT_OWNER_CHANGED'}},409));
 assert.equal(await page.locator(`[data-library-entry-id="${secondId}"]`).count(),1,'late response for previously selected detail cannot clear current list');
 assert.equal(await page.locator('[data-library-action="refresh"]').isEnabled(),true);
 await page.locator(`[data-library-entry-id="${secondId}"]`).click();await page.waitForFunction(()=>window.requests.length===5);
 await page.evaluate(()=>window.respond(4,{ok:false,error:{code:'COMPONENT_OWNER_CHANGED'}},409));await page.getByRole('alert').filter({hasText:/fiók megváltozott/}).waitFor();
 await page.evaluate(()=>{window.controller.refreshContext();window.controller.hide();window.controller.show();window.controller.refreshContext()});assert.equal(await page.evaluate(()=>window.requests.length),5,'stale owner cannot cause repeated refetch');assert.equal(await page.locator('[data-library-entry-id]').count(),0);assert.equal(await page.locator('[data-library-action="create"]').isDisabled(),true);
 await page.evaluate(()=>{window.ctx={...window.ctx,ownerId:'owner-C',siteId:'site-C'};window.controller.refreshContext()});await page.waitForFunction(()=>window.requests.length===6);
 await page.evaluate(()=>window.respond(5,{ok:false,error:{code:'COMPONENT_LIBRARY_UNAVAILABLE'}},503));await page.getByRole('alert').filter({hasText:/nem érhető el/}).waitFor();
 assert.equal(await page.locator('[data-library-action="create"]').isDisabled(),true);assert.equal(await page.locator('[data-library-action="import"]').isDisabled(),true);assert.equal(await page.locator('[data-library-action="refresh"]').isEnabled(),true);
 await page.locator('[data-library-action="refresh"]').click();await page.waitForFunction(()=>window.requests.length===7);await page.evaluate(()=>window.respond(6,{ok:true,data:{items:[]}}));await page.waitForFunction(()=>!document.querySelector('[data-library-action="create"]').disabled);assert.equal(await page.evaluate(()=>window.captureCalls),0);
 // The archive view has its own request generation; a late archived
 // response must never replace a newly selected active list.
 await page.locator('[data-library-action="view-archived"]').click();await page.waitForFunction(()=>window.requests.length===8);
 await page.locator('[data-library-action="view-active"]').click();await page.waitForFunction(()=>window.requests.length===9);
 await page.evaluate(data=>window.respond(8,{ok:true,data:{items:[data]}}),item(secondId,'Aktív C'));
 await page.locator(`[data-library-entry-id="${secondId}"]`).waitFor();
 await page.evaluate(data=>window.respond(7,{ok:true,data:{items:[data]}}),{...item(firstId,'Régi archivált'),archivedAt:'2026-12-01'});
 assert.equal(await page.locator(`[data-library-entry-id="${firstId}"]`).count(),0);
 assert.equal(await page.locator('[data-library-action="view-active"]').getAttribute('aria-pressed'),'true');
 const snapshotFor=(scope,name)=>{
  const document=createDocument(createPage(),{modern:true});document.siteId=scope;
  const model=createEditorState(document);
  execute(model,{type:'block.insert',payload:{templateId:'creator-hero',parentId:activePage(model).rootId}});
  return validateLibrarySnapshot({...captureEditorBlock(model.document,model.selection.primaryId),name},scope);
 };
 // The alternative action is independent of page selection/capture. It
 // reuses the already validated stored definition, never the canvas.
 await page.evaluate(()=>{window.ctx={...window.ctx,selection:null,canCapture:false,canInsert:false};window.controller.refreshContext({load:false})});
 const source=snapshotFor('site-C','Aktív C');
 await page.locator(`[data-library-entry-id="${secondId}"]`).click();await page.waitForFunction(()=>window.requests.length===10);
 await page.evaluate(data=>window.respond(9,{ok:true,data}),{...item(secondId,source.name),snapshot:source});
 const variantAction=page.locator('[data-library-action="create-variant"]');
 await variantAction.waitFor();await page.waitForFunction(()=>!document.querySelector('[data-library-action="create-variant"]').disabled);
 assert.equal(await page.locator('[data-library-action="create"]').isDisabled(),true);
 assert.equal(await page.locator('[data-library-action="insert-copy"]').isDisabled(),true);
 const candidate=page.getByLabel('Új változat neve',{exact:true});
 await candidate.fill('Aktív C – mobil');
 // Reject an invalid create response which tries to reuse the existing
 // source identifier. The source detail/list must not be overwritten.
 await variantAction.click();await page.waitForFunction(()=>window.requests.length===11);
 const createBody=await page.evaluate(()=>JSON.parse(window.requests[10].opts.body));
 assert.deepEqual(createBody,{action:'create',expectedOwnerId:'owner-C',expectedSiteId:'site-C',snapshot:{...source,name:'Aktív C – mobil'}});
 assert.equal(await variantAction.isDisabled(),true,'pending create prevents duplicate clicks');
 await page.evaluate(data=>window.respond(10,{ok:true,data}),{...item(secondId,createBody.snapshot.name),snapshot:createBody.snapshot});
 await page.getByRole('alert').filter({hasText:/művelete nem sikerült/}).waitFor();
 assert.match(await page.locator(`[data-library-entry-id="${secondId}"]`).innerText(),/Aktív C/);
 assert.equal(await page.locator('#componentLibraryDetail h4').first().textContent(),'Aktív C');
 // Switch site during the next create. A late successful old-owner
 // response must be discarded even if the request ignores abort.
 await variantAction.click();await page.waitForFunction(()=>window.requests.length===12);
 await page.evaluate(()=>{window.ctx={...window.ctx,ownerId:'owner-D',siteId:'site-D',pageId:'page-D'};window.controller.refreshContext()});
 await page.waitForFunction(()=>window.requests.length===13);
 assert.equal(await page.evaluate(()=>window.requests[11].opts.signal.aborted),true);
 const full=Array.from({length:100},(_,i)=>item(crypto.randomUUID(),`D komponens ${i+1}`));
 await page.evaluate(data=>window.respond(12,{ok:true,data:{items:data}}),full);
 await page.locator(`[data-library-entry-id="${full[0].id}"]`).waitFor();
 await page.evaluate(async data=>{window.respond(11,{ok:true,data});await new Promise(resolve=>setTimeout(resolve,0))},{...item(firstId,createBody.snapshot.name),snapshot:createBody.snapshot});
 assert.equal(await page.locator(`[data-library-entry-id="${firstId}"]`).count(),0);assert.equal(await page.locator('[data-library-entry-id]').count(),100);
 assert.equal(await page.evaluate(()=>window.captureCalls),0);
 await page.locator(`[data-library-entry-id="${full[0].id}"]`).click();await page.waitForFunction(()=>window.requests.length===14);
 const fullDetail={...full[0],snapshot:snapshotFor('site-D',full[0].name)};
 await page.evaluate(data=>window.respond(13,{ok:true,data}),fullDetail);
 await variantAction.waitFor();assert.equal(await variantAction.isDisabled(),true,'capacity must disable alternative creation');
 assert.match(await page.locator('#componentLibraryVariantHint').innerText(),/100 aktív/);
 // Two distinct sources may have the same version and an identical stored
 // snapshot. An old comparison must not authorize the newly pinned source.
 await page.evaluate(id=>{window.ctx.selection={id:'pin',name:'Rögzített példa',locked:false,instance:{linked:true,libraryId:id,revision:1,baseline:'fp1:1:0000000000000000',locallyModified:false,canRefresh:true}};window.controller.refreshContext({load:false})},secondId);
 const switchAction=page.locator('[data-library-action="switch-alternative"]'),compareAction=page.locator('[data-library-action="compare-alternative"]'),confirmAction=page.locator('[data-library-action="confirm"]');
 await compareAction.click();await switchAction.click();await page.locator('#componentLibraryConfirm').waitFor();
 await page.evaluate(id=>{window.ctx.selection.instance.libraryId=id;window.controller.refreshContext({load:false})},thirdId);
 assert.equal(await switchAction.isDisabled(),true);assert.equal(await page.locator('#componentLibraryConfirm').isHidden(),true);assert.equal(await page.evaluate(()=>window.switchCalls.length),0);
 await compareAction.click();await switchAction.click();await confirmAction.click();
 await page.waitForFunction(()=>window.requests.length===15);
 assert.equal(await page.evaluate(()=>new URL(window.requests[14].url,location.href).searchParams.get('checkpoint')),'1');
 const checkpointData={id:fullDetail.id,revision:fullDetail.revision,checkpoint:createComponentCheckpoint(fullDetail,'site-D')};
 await page.evaluate(data=>window.respond(14,{ok:true,data}),checkpointData);
 await page.waitForFunction(()=>window.switchCalls.length===1);
 assert.equal(await page.evaluate(()=>window.switchCalls[0].expectedSource.libraryId),thirdId);
 await compareAction.click();await switchAction.click();await confirmAction.click();
 await page.waitForFunction(()=>window.requests.length===16);
 await page.evaluate(()=>{window.ctx.siteId='site-E';window.controller.refreshContext()});
 assert.equal(await page.locator('#componentLibraryConfirm').isHidden(),true);assert.equal(await page.evaluate(()=>window.switchCalls.length),1);
 assert.equal(await page.evaluate(()=>window.requests[15].opts.signal.aborted),true);
 await page.waitForFunction(()=>window.requests.length===17);await page.evaluate(data=>window.respond(15,{ok:true,data}),checkpointData);
 await page.evaluate(()=>window.respond(16,{ok:true,data:{items:[]}}));
 await page.waitForFunction(()=>window.switchCalls.length===1);
 const mobile=await page.locator('#componentLibrary').evaluate(el=>({width:el.getBoundingClientRect().width,client:el.clientWidth,scroll:el.scrollWidth,heights:[...el.querySelectorAll('button,input')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height)}));
 assert.ok(mobile.width<=320&&mobile.scroll<=mobile.client+1,'narrow library has no horizontal overflow');assert.ok(mobile.heights.every(height=>height>=44),'mobile controls have 44px touch targets');
});

test('site usage panel renders bounded saved snapshots, only navigates active drafts and discards late account results',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/usage-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentUsagePanel} from '/editor-v2/ui/component-usage.js';
    window.ctx={ownerId:'owner-A',siteId:'site-A'};window.detail={id:'11111111-1111-4111-8111-111111111111',revision:2,archivedAt:null};window.requests=[];window.targets=[];window.denials=[];window.active=true;
    window.controller=createComponentUsagePanel({getContext:()=>window.ctx,getCurrentDetail:()=>window.detail,canRead:()=>window.active,onNavigateUsage:target=>{window.targets.push(target);return true},onUnauthorized:(code,status)=>{window.denials.push([code,status]);window.active=false;window.controller.refresh()},fetcher:(url,opts)=>new Promise(resolve=>window.requests.push({url,opts,resolve}))});
    document.querySelector('#host').append(window.controller.element);window.controller.refresh();
    window.respond=(index,data,status=200)=>window.requests[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const page=await fixture.browser.newPage({viewport:{width:420,height:900}});await page.goto(`${fixture.base}/usage-fixture`);
 const panel=page.locator('#componentLibraryUsage'),action=name=>panel.locator(`[data-library-action="${name}"]`);
 await panel.waitFor();assert.equal(await page.evaluate(()=>window.requests.length),0,'never fetch automatically');
 const pin={nodeId:'pin-0',name:'<img src=x onerror=alert(1)>',revision:1,nested:true};
 const activePage={pageId:'p1',title:'Active page',slug:'same-slug',archived:false,draftVersion:4,publishedVersion:3,publishedState:'live',draft:{complete:true,items:[pin]},published:{complete:true,items:[pin]}};
 const archivedPage={...activePage,pageId:'p2',title:'Archived page',archived:true,publishedState:'retained'};
 const incomplete={...activePage,pageId:'p3',title:'Incomplete page',draft:{complete:false,items:[]},publishedState:'none',publishedVersion:null,published:{complete:true,items:[]}};
 const report={id:'11111111-1111-4111-8111-111111111111',siteId:'site-A',currentRevision:2,archived:false,scannedPages:8,incompleteSnapshots:1,items:[activePage,archivedPage,incomplete],nextAfterPageId:'p8'};
 await action('usage-load').click();await page.waitForFunction(()=>window.requests.length===1);
 assert.equal(await page.evaluate(()=>window.requests[0].opts.cache),'no-store');
 assert.equal(await page.evaluate(()=>new URL(window.requests[0].url,location.origin).searchParams.toString()),'expectedOwnerId=owner-A&expectedSiteId=site-A&id=11111111-1111-4111-8111-111111111111&usage=1&expectedRevision=2');
 await page.evaluate(r=>window.respond(0,{ok:true,data:r}),report);
 await panel.getByText('Active page (same-slug)',{exact:true}).waitFor();
 assert.equal(await action('usage-navigate').count(),1,'published and archived pins cannot invoke editor navigation');
 assert.equal(await panel.locator('img').count(),0,'node names are plain text');
 assert.match(await panel.innerText(),/beágyazott/);assert.match(await panel.innerText(),/nem ellenőrizhető/);
 await action('usage-navigate').click();await page.waitForFunction(()=>window.targets.length===1);
 assert.deepEqual(await page.evaluate(()=>window.targets[0]),{ownerId:'owner-A',siteId:'site-A',componentId:report.id,componentRevision:2,pageId:'p1',draftVersion:4,nodeId:'pin-0',revision:1});
 await action('usage-more').click();await page.waitForFunction(()=>window.requests.length===2);assert.equal(await page.evaluate(()=>new URL(window.requests[1].url,location.origin).searchParams.get('usageAfter')),'p8');
 await page.evaluate(()=>{window.ctx={ownerId:'owner-B',siteId:'site-B'};window.controller.refresh()});assert.equal(await page.evaluate(()=>window.requests[1].opts.signal.aborted),true);
 await page.evaluate(r=>window.respond(1,{ok:true,data:{...r,scannedPages:1,incompleteSnapshots:0,items:[{...r.items[0],pageId:'p9',title:'Stale A private title'}],nextAfterPageId:null}}),report);
 assert.doesNotMatch(await panel.innerText(),/Stale A private title|Active page|Archived page/);
 await action('usage-load').click();await page.waitForFunction(()=>window.requests.length===3);
 await page.evaluate(()=>window.respond(2,{ok:false,error:{code:'SITE_ACCESS_DENIED'}},403));await page.waitForFunction(()=>window.denials.length===1);
 assert.equal(await panel.isVisible(),false);assert.equal(await action('usage-navigate').count(),0);
});

test('historical component usage mode is explicit, paginated, read-only and isolates stale master/account responses',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/history-usage-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentUsagePanel} from '/editor-v2/ui/component-usage.js';
    window.ctx={ownerId:'owner-A',siteId:'site-A'};window.detail={id:'11111111-1111-4111-8111-111111111111',revision:2,archivedAt:null};window.requests=[];window.targets=[];window.denials=[];window.active=true;
    window.controller=createComponentUsagePanel({getContext:()=>window.ctx,getCurrentDetail:()=>window.detail,canRead:()=>window.active,onNavigateUsage:target=>{window.targets.push(target);return true},onUnauthorized:(code,status)=>{window.denials.push([code,status]);window.active=false;window.controller.refresh()},fetcher:(url,opts)=>new Promise(resolve=>window.requests.push({url,opts,resolve}))});
    document.querySelector('#host').append(window.controller.element);window.controller.refresh();
    window.respond=(index,data,status=200)=>window.requests[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const page=await fixture.browser.newPage({viewport:{width:420,height:900}});await page.goto(`${fixture.base}/history-usage-fixture`);
 const panel=page.locator('#componentLibraryUsage'),action=name=>panel.locator(`[data-library-action="${name}"]`);await panel.waitFor();assert.equal(await page.evaluate(()=>window.requests.length),0);
 const pin={nodeId:'pin-0',name:'<img src=x onerror=alert(1)>',revision:1,nested:true};
 const currentPage={pageId:'p1',title:'Current page',slug:'same-slug',archived:false,draftVersion:4,publishedVersion:null,publishedState:'none',draft:{complete:true,items:[pin]},published:{complete:true,items:[]}};
 const base={id:'11111111-1111-4111-8111-111111111111',siteId:'site-A',currentRevision:2,archived:false};
 const current={...base,scannedPages:1,incompleteSnapshots:0,items:[currentPage],nextAfterPageId:null};
 const historical={...base,mode:'history',scannedRevisions:8,incompleteSnapshots:1,nextAfter:{pageId:'p1',version:8},items:[{pageId:'p1',version:2,title:'Recorded page',slug:'same-slug',archived:false,snapshot:{complete:true,items:[pin]}},{pageId:'p1',version:3,title:'Recorded page',slug:'same-slug',archived:false,snapshot:{complete:false,items:[]}}]};
 await action('usage-load').click();await page.waitForFunction(()=>window.requests.length===1);await page.evaluate(r=>window.respond(0,{ok:true,data:r}),current);await action('usage-navigate').waitFor();
 await action('usage-history-load').click();await page.waitForFunction(()=>window.requests.length===2);assert.equal(await action('usage-navigate').count(),0, 'old actionable draft rows disappear during the mode change');
 assert.equal(await page.evaluate(()=>new URL(window.requests[1].url,location.origin).searchParams.toString()),'expectedOwnerId=owner-A&expectedSiteId=site-A&id=11111111-1111-4111-8111-111111111111&usage=history&expectedRevision=2');
 assert.equal(await page.evaluate(()=>window.requests[1].opts.cache),'no-store');await page.evaluate(r=>window.respond(1,{ok:true,data:r}),historical);
 await panel.getByText('Recorded page (same-slug) — mentett oldalverzió v2',{exact:true}).waitFor();assert.equal(await action('usage-navigate').count(),0,'recorded revisions never expose layer navigation');assert.equal(await panel.locator('img').count(),0);
 assert.match(await panel.innerText(),/Ellenőrzött mentett oldalverziók: 8/);assert.match(await panel.innerText(),/Előfordulások a verziókban: 1/);assert.match(await panel.innerText(),/nem ellenőrizhető/);
 await action('usage-history-more').click();await page.waitForFunction(()=>window.requests.length===3);
 assert.deepEqual(await page.evaluate(()=>{const q=new URL(window.requests[2].url,location.origin).searchParams;return [q.get('usageAfter'),q.get('usageAfterRevision')];}),['p1','8']);
 await page.evaluate(r=>window.respond(2,{ok:true,data:{...r,scannedRevisions:1,incompleteSnapshots:0,nextAfter:null,items:[{...r.items[0],version:9}]}}),historical);
 await panel.getByText('Recorded page (same-slug) — mentett oldalverzió v9',{exact:true}).waitFor();assert.match(await panel.innerText(),/Ellenőrzött mentett oldalverziók: 9/);assert.match(await panel.innerText(),/Előfordulások a verziókban: 2/);assert.equal(await action('usage-history-more').isVisible(),false);
 await action('usage-history-load').click();await page.waitForFunction(()=>window.requests.length===4);
 await page.evaluate(()=>{window.detail={...window.detail,revision:3};window.controller.refresh()});assert.equal(await page.evaluate(()=>window.requests[3].opts.signal.aborted),true);
 await page.evaluate(r=>window.respond(3,{ok:true,data:{...r,items:[{...r.items[0],title:'Stale master private title'}],incompleteSnapshots:0}}),historical);
 assert.doesNotMatch(await panel.innerText(),/Stale master private title|Recorded page/);
 await action('usage-history-load').click();await page.waitForFunction(()=>window.requests.length===5);
 await page.evaluate(()=>{window.ctx={ownerId:'owner-B',siteId:'site-B'};window.controller.refresh()});assert.equal(await page.evaluate(()=>window.requests[4].opts.signal.aborted),true);
 await page.evaluate(r=>window.respond(4,{ok:true,data:{...r,currentRevision:3,items:[{...r.items[0],title:'Stale account private title'}],incompleteSnapshots:0}}),historical);
 assert.doesNotMatch(await panel.innerText(),/Stale account private title/);
 await action('usage-history-load').click();await page.waitForFunction(()=>window.requests.length===6);
 await page.evaluate(()=>window.respond(5,{ok:false,error:{code:'SITE_ACCESS_DENIED'}},403));await page.waitForFunction(()=>window.denials.length===1);assert.equal(await panel.isVisible(),false);assert.equal(await page.evaluate(()=>window.targets.length),0);
});


test('portable component downloads and independent import use the real editor, exact context, explicit confirmation and separate Save/Publish',async t=>{
 const initial=createDocument(createPage({id:pageId,name:'Komponenskönyvtár',slug:'components'}),{modern:true});initial.siteId=siteId;
 const model=createEditorState(initial),rootId=activePage(model).rootId;
 execute(model,{type:'element.add',payload:{type:'section',parentId:rootId,name:'Forrásblokk',authored:true}});const sourceId=model.selection.primaryId;
 execute(model,{type:'element.add',payload:{type:'heading',parentId:sourceId,authored:true,props:{text:'Átvihető tartalom'}}});
 const master=crypto.randomUUID(),sourceSnapshot=validateLibrarySnapshot(captureEditorBlock(model.document,sourceId),siteId);
 const source={id:master,name:sourceSnapshot.name,revision:1,updatedAt:'2026-12-08T12:00:00Z',archivedAt:null,snapshot:sourceSnapshot};
 let draft=structuredClone(model.document),published=structuredClone(draft),pageRevision=1;
 const entries=new Map([[master,structuredClone(source)]]),apiReads=[],libraryWrites=[],pageWrites=[];
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const ok=data=>json(res,{ok:true,data});const fail=(code,status)=>json(res,{ok:false,error:{code}},status);
  if(url.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:ownerId,role:'admin'}});
  if(url.pathname==='/api/admin/editor/preferences')return ok({paletteFavoriteTypes:[],revisions:{paletteFavoriteTypes:0,workspace:0,layerTreeByPage:0}});
  if(url.pathname==='/api/admin/pages')return ok(url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'components',title:'Komponenskönyvtár',content:draft,revision:pageRevision,isPublished:true,publishedRevisionId:'published'}]);
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return ok({page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:`rev-${pageRevision}`,version:pageRevision}]});
   const body=await readJson(req);pageWrites.push(body);draft=structuredClone(body.document);pageRevision++;if(body.publish)published=structuredClone(draft);return ok({pageId,version:pageRevision,revisionId:`rev-${pageRevision}`,published:body.publish});
  }
  if(url.pathname==='/api/admin/editor-components'){
   if(req.method==='GET'){
    const query=Object.fromEntries(url.searchParams);apiReads.push(query);
    if(query.expectedOwnerId!==ownerId||query.expectedSiteId!==siteId)return fail('COMPONENT_OWNER_CHANGED',409);
    if(query.id){const entry=entries.get(query.id);if(!entry)return fail('COMPONENT_NOT_FOUND',404);
     if(query.portable==='1'){
      if(Number(query.expectedRevision)!==entry.revision)return fail('COMPONENT_REVISION_CONFLICT',409);
      return ok({id:entry.id,revision:entry.revision,manifest:createPortableComponentTransfer(entry.snapshot,siteId)});
     }
     return ok(entry);
    }
    return ok({items:[...entries.values()].map(({snapshot,...meta})=>meta)});
   }
   const body=await readJson(req);libraryWrites.push(body);
   if(body.expectedOwnerId!==ownerId||body.expectedSiteId!==siteId)return fail('COMPONENT_OWNER_CHANGED',409);
   if(body.action!=='portable-import')return fail('INVALID_COMPONENT_ACTION',400);
   const snapshot=materializePortableComponentTransfer(body.manifest,siteId),id=crypto.randomUUID(),entry={id,name:snapshot.name,revision:1,updatedAt:'2026-12-08T12:01:00Z',archivedAt:null,snapshot};entries.set(id,entry);return ok(entry);
  }
  if(url.pathname==='/api/public/pages')return ok({id:pageId,slug:'components',title:'Komponenskönyvtár',description:'',content:published.pages[pageId]});
  if(url.pathname==='/api/public/navigation')return ok({items:[]});
  if(url.pathname==='/api/public/presentation')return ok({tokens:{}});
  if(url.pathname.startsWith('/api/'))return ok({});
  return staticFile(url.pathname==='/p/components'?'/visual-page.html':url.pathname,res);
 });
 const editor=await fixture.browser.newPage({viewport:{width:1366,height:900}}),viewer=await fixture.browser.newPage({viewport:{width:1366,height:900}}),errors=[];
 editor.setDefaultTimeout(15000);viewer.setDefaultTimeout(15000);editor.on('pageerror',err=>errors.push(err.message));viewer.on('pageerror',err=>errors.push(err.message));
 const ui=editor.locator('#componentLibrary'),detail=ui.locator('#componentLibraryDetail'),action=name=>ui.locator(`[data-library-action="${name}"]`);
 await editor.goto(`${fixture.base}/editor-v2/index.html?pageId=${pageId}`);
 await editor.locator('.rail-btn[data-tab="layers"]').click();await editor.locator(`#layersTree .layer-row[data-node-id="${rootId}"]`).click();
 await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill('');const toggle=editor.locator('#editorPersistentComponentLibrary .element-group-title');await toggle.waitFor();if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 await ui.locator(`[data-library-entry-id="${master}"]`).click();await detail.getByRole('heading',{name:source.name,exact:true}).waitFor();
 const draftBeforeTransfer=structuredClone(draft),publishedBeforeTransfer=structuredClone(published),readsBeforeTransfer=apiReads.length;
 await action('portable-export').click();await ui.locator('#componentLibraryConfirm').getByText(/személyes vagy üzleti információk/).waitFor();await action('cancel').click();assert.equal(apiReads.length,readsBeforeTransfer);assert.equal(libraryWrites.length,0);
 await action('portable-export').click();const [portableDownload]=await Promise.all([editor.waitForEvent('download'),action('confirm').click()]);
 assert.match(portableDownload.suggestedFilename(),/-hordozhato\.json$/);const portableManifest=JSON.parse(await readFile(await portableDownload.path(),'utf8'));
 assert.equal(portableManifest.snapshot.clipboard.siteId,'*');assert.equal(JSON.stringify(portableManifest).includes(siteId),false);assert.equal(JSON.stringify(portableManifest).includes(master),false);
 assert.equal(apiReads.at(-1).expectedRevision,'1');assert.equal(apiReads.at(-1).expectedOwnerId,ownerId);assert.equal(apiReads.at(-1).expectedSiteId,siteId);assert.equal(libraryWrites.length,0);assert.equal(pageWrites.length,0);
 const portableFile=ui.getByLabel('Komponens JSON-fájl',{exact:true});const invalidPortable=structuredClone(portableManifest);invalidPortable.snapshot.clipboard.siteId=siteId;
 await portableFile.setInputFiles({name:'invalid-portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalidPortable))});await ui.getByRole('alert').waitFor();assert.equal(await action('import').isDisabled(),true);
 await portableFile.setInputFiles({name:'portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(portableManifest))});await ui.getByText(/Hordozható másolat:.*új, független/).waitFor();await action('import').click();
 await editor.waitForFunction(()=>document.querySelector('#componentLibrary')?.getAttribute('aria-busy')==='false'&&document.querySelector('#componentLibrary [data-library-entry-id][aria-pressed=true]')?.getAttribute('data-library-entry-id')!==undefined);
 const importedPortable=[...entries.values()].find(e=>e.id!==master);assert.ok(importedPortable);assert.equal(importedPortable.revision,1);assert.equal(importedPortable.snapshot.clipboard.siteId,siteId);assert.notEqual(importedPortable.snapshot.clipboard.rootIds[0],source.snapshot.clipboard.rootIds[0]);
 await ui.locator(`[data-library-entry-id="${importedPortable.id}"][aria-pressed="true"]`).waitFor();
 assert.equal(libraryWrites.at(-1).action,'portable-import');assert.equal(libraryWrites.at(-1).expectedOwnerId,ownerId);assert.equal(libraryWrites.at(-1).expectedSiteId,siteId);assert.deepEqual(entries.get(master),source);assert.deepEqual(draft,draftBeforeTransfer);assert.deepEqual(published,publishedBeforeTransfer);assert.equal(pageWrites.length,0);
 await action('insert-linked').click();const instanceId=(await editor.locator('#selection').textContent()).replace('Kijelölés: ','').trim();assert.ok(instanceId&&instanceId!==sourceId);assert.equal(pageWrites.length,0);
 await viewer.goto(`${fixture.base}/p/components`);assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${instanceId}"]`).count(),0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 assert.equal(pageWrites.length,1);assert.equal(pageWrites[0].publish,false);assert.equal(draft.pages[pageId].nodes[instanceId].component.libraryId,importedPortable.id);assert.equal(published.pages[pageId].nodes[instanceId],undefined);
 await viewer.reload();assert.equal(await viewer.locator(`.visual-editor-node[data-node-id="${instanceId}"]`).count(),0);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');await viewer.reload();await viewer.locator(`.visual-editor-node[data-node-id="${instanceId}"]`).waitFor();assert.deepEqual(errors,[]);
});

test('component library revocation clears a pending detail response after a direct access denial',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/revoked-library-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentLibrary} from '/editor-v2/ui/component-library.js';
    window.ctx={ownerId:'owner-A',siteId:'site-A',pageId:'page-A',selection:null,canCapture:false,canInsert:false};window.requests=[];
    window.controller=createComponentLibrary({getContext:()=>window.ctx,fetcher:(url,opts)=>new Promise(resolve=>window.requests.push({url,opts,resolve}))});
    document.querySelector('#host').append(window.controller.element);window.controller.show();
    window.respond=(index,data,status=200)=>window.requests[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const page=await fixture.browser.newPage({viewport:{width:420,height:900}});await page.goto(`${fixture.base}/revoked-library-fixture`);
 const id='11111111-1111-4111-8111-111111111111',item={id,name:'Tulajdonosi komponens',revision:1,updatedAt:'2026-12-30',archivedAt:null};
 await page.waitForFunction(()=>window.requests.length===1);await page.evaluate(row=>window.respond(0,{ok:true,data:{items:[row]}}),item);
 await page.locator(`[data-library-entry-id="${id}"]`).click();await page.waitForFunction(()=>window.requests.length===2);
 await page.locator('[data-library-action="refresh"]').click();await page.waitForFunction(()=>window.requests.length===3);
 await page.evaluate(()=>window.respond(2,{ok:false,error:{code:'SITE_ACCESS_DENIED'}},403));
 await page.getByRole('alert').filter({hasText:/Nincs jogosultságod/}).waitFor();
 assert.equal(await page.locator(`[data-library-entry-id="${id}"]`).count(),0,'revoked scope removes the previously loaded private list');
 assert.equal(await page.locator('[data-library-action="create"]').isDisabled(),true);
 const snapshot=(()=>{const document=createDocument(createPage(),{modern:true});document.siteId='site-A';const model=createEditorState(document);execute(model,{type:'block.insert',payload:{templateId:'creator-hero',parentId:activePage(model).rootId}});return validateLibrarySnapshot({...captureEditorBlock(model.document,model.selection.primaryId),name:item.name},'site-A')})();
 await page.evaluate(({row,data})=>window.respond(1,{ok:true,data:{...row,snapshot:data}}),{row:item,data:snapshot});
 await page.waitForTimeout(30);
 assert.equal(await page.locator(`[data-library-entry-id="${id}"]`).count(),0,'late detail response cannot restore data after access denial');
 assert.doesNotMatch(await page.locator('#componentLibraryDetail').innerText(),/Tulajdonosi komponens/,'late detail response cannot repopulate the private detail panel');
 await page.evaluate(()=>window.controller.refreshContext());
 assert.equal(await page.evaluate(()=>window.requests.length),3,'blocked scope does not silently retry after a context refresh');
});

test('site family catalogue drops late owner/site responses, filters only confirmed current scope and clears revoked data',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/family-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentFamilyLibrary} from '/editor-v2/ui/component-family-library.js';
    window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
    window.calls=[];window.errors=[];window.filters=0;
    window.family=createComponentFamilyLibrary({getContext:()=>window.ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onSelectComponent:()=>{},onFilterChange:()=>filters++,onAuthError:e=>{errors.push(e.status);ctx.active=false;family.refresh()}});
    document.querySelector('#host').append(family.element);family.refresh();
    window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const tab=await fixture.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await tab.goto(fixture.base+'/family-fixture');
 const panel=tab.locator('#componentFamilyLibrary'),uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const registry=(name,id)=>({version:1,revision:1,families:[{id:uid(id),name,axes:[{id:uid(id+1),label:'Méret',values:[{id:uid(id+2),label:'Kicsi'},{id:uid(id+3),label:'Nagy'}]}],members:[]}]});
 await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>window.calls?.length===1);
 await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};family.refresh()});await tab.waitForFunction(()=>window.calls.length===2);
 await tab.evaluate(data=>respond(1,{ok:true,data:{siteId:'site-B',registry:data}}),registry('B webhely családja',10));await panel.getByRole('heading',{name:'Család: B webhely családja'}).waitFor();
 await tab.evaluate(data=>respond(0,{ok:true,data:{siteId:'site-A',registry:data}}),registry('A titkos családja',20));
 assert.ok(!(await panel.innerText()).includes('A titkos családja'));assert.equal(await tab.evaluate(()=>calls[0].opts.signal.aborted),true);
 await panel.locator('[data-family-action="filter"]').click();assert.equal(await tab.evaluate(()=>family.filteredFamily()?.name),'B webhely családja');
 await panel.locator('[data-family-action="reload"]').click();await tab.waitForFunction(()=>calls.length===3);
 await tab.evaluate(()=>respond(2,{ok:false,error:{code:'COMPONENT_OWNER_CHANGED'}},409));
 await tab.waitForFunction(()=>errors.length===1);assert.equal(await panel.isVisible(),false);assert.equal(await tab.evaluate(()=>family.filteredFamily()),null);assert.ok(!(await panel.textContent()).includes('B webhely családja'));
 assert.deepEqual(await tab.evaluate(()=>calls.map(r=>new URL(r.url,location.origin).searchParams.toString())),['families=1&expectedOwnerId=owner-A&expectedSiteId=site-A','families=1&expectedOwnerId=owner-B&expectedSiteId=site-B','families=1&expectedOwnerId=owner-B&expectedSiteId=site-B']);
 assert.ok(await tab.evaluate(()=>calls.every(r=>!r.opts.method)));
});

test('instance family picker discards stale scope and A-B-A selection reads, never exposes old catalogue or writes',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/instance-family-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentLibrary} from '/editor-v2/ui/component-library.js';
    const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
    window.ctx={ownerId:'owner-A',siteId:'site-A',pageId:'page-A',selection:{id:'node-A',instance:{linked:true,canRefresh:true,locallyModified:false,libraryId:uid(1),revision:1,baseline:'A'}},canCapture:false,canInsert:true};
    window.calls=[];window.switches=0;
    window.library=createComponentLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onSwitch:()=>{switches++;return true}});
    document.querySelector('#host').append(library.element);library.show();
    window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const tab=await fixture.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await tab.goto(fixture.base+'/instance-family-fixture');
 const picker=tab.locator('#componentFamilyPicker'),load=picker.locator('[data-library-action="family-picker-load"]'),choice=picker.locator('#componentFamilyPickerChoice'),status=picker.locator('#componentFamilyPickerStatus');
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0'),items=(a,b,name)=>[{id:uid(a),name:name+' source',revision:1,archivedAt:null},{id:uid(b),name:name+' target',revision:1,archivedAt:null}];
 const registry=(name,a,b,id)=>({version:1,revision:1,families:[{id:uid(id),name,axes:[{id:uid(id+1),label:'Size',values:[{id:uid(id+2),label:'Small'},{id:uid(id+3),label:'Large'}]}],members:[{componentId:uid(a),coordinates:[{axisId:uid(id+1),valueId:uid(id+2)}]},{componentId:uid(b),coordinates:[{axisId:uid(id+1),valueId:uid(id+3)}]}]}]});
 const aItems=items(1,2,'A secret'),bItems=items(3,4,'B own');
 await tab.waitForFunction(()=>window.calls?.length===1);await tab.evaluate(data=>respond(0,{ok:true,data:{items:data}}),aItems);
 await load.click();await tab.waitForFunction(()=>calls.length===3);
 // Same scope/selection key returns to A after visiting B; generation must
 // invalidate the first in-flight read even though its final key matches.
 await tab.evaluate(()=>{const a=ctx.selection;ctx.selection={...a,id:'node-other'};library.refreshContext();ctx.selection=a;library.refreshContext()});
 await tab.evaluate(({reg,items})=>{respond(1,{ok:true,data:{siteId:'site-A',registry:reg}});respond(2,{ok:true,data:{items}})}, {reg:registry('A stale family',1,2,10),items:aItems});
 await load.waitFor({state:'visible'});await tab.waitForFunction(()=>!document.querySelector('[data-library-action="family-picker-load"]').disabled);
 assert.equal(await choice.isVisible(),false);assert.ok(!(await status.innerText()).includes('A stale family'));
 await load.click();await tab.waitForFunction(()=>calls.length===5);
 // Account/site reset while own catalogue and masters are pending.
 await tab.evaluate(id=>{ctx={ownerId:'owner-B',siteId:'site-B',pageId:'page-B',selection:{id:'node-B',instance:{linked:true,canRefresh:true,locallyModified:false,libraryId:id,revision:1,baseline:'B'}},canCapture:false,canInsert:true};library.refreshContext()},uid(3));
 await tab.waitForFunction(()=>calls.length===6);
 await tab.evaluate(data=>respond(5,{ok:true,data:{items:data}}),bItems);
 await tab.evaluate(({reg,items})=>{respond(3,{ok:true,data:{siteId:'site-A',registry:reg}});respond(4,{ok:true,data:{items}})}, {reg:registry('A secret family',1,2,10),items:aItems});
 await tab.waitForFunction(()=>!document.querySelector('[data-library-action="family-picker-load"]').disabled);
 assert.equal(await choice.isVisible(),false);assert.ok(!(await picker.innerText()).includes('A secret'));
 await load.click();await tab.waitForFunction(()=>calls.length===8);
 await tab.evaluate(({reg,items})=>{respond(6,{ok:true,data:{siteId:'site-B',registry:reg}});respond(7,{ok:true,data:{items}})}, {reg:registry('B own family',3,4,20),items:bItems});
 await choice.waitFor({state:'visible'});assert.deepEqual(await choice.locator('option').evaluateAll(x=>x.map(o=>o.value)),['',uid(4)]);assert.match(await picker.innerText(),/B own family/);assert.ok(!(await picker.innerText()).includes('A secret'));
 assert.equal(await tab.evaluate(()=>switches),0);assert.ok(await tab.evaluate(()=>calls.every(r=>!r.opts.method)));
});

test('named family text slot panel drops late tenant reads and exposes only explicit active family declarations',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/family-slot-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><div id="host"></div><script type="module">
    import {createComponentFamilySlotLibrary} from '/editor-v2/ui/component-family-slot-library.js';
    window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
    window.calls=[];window.errors=[];
    window.panel=createComponentFamilySlotLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onAuthError:e=>{errors.push(e.status);ctx.active=false;panel.refresh()}});
    document.querySelector('#host').append(panel.element);panel.refresh();
    window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const tab=await fixture.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await tab.goto(fixture.base+'/family-slot-fixture');
 const panel=tab.locator('#componentFamilySlotLibrary'),uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const data=(site,name,id)=>({siteId:site,catalog:{version:1,revision:1,families:[{id:uid(id),name,axes:[{id:uid(id+1),label:'Size',values:[{id:uid(id+2),label:'Small'},{id:uid(id+3),label:'Large'}]}],members:[]}]},registry:{version:1,revision:1,families:[{familyId:uid(id),slots:[{id:uid(id+4),name:name+' text slot',kind:'plain-text',bindings:[]}]}]}});
 await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>window.calls?.length===1);
 await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};panel.refresh()});await tab.waitForFunction(()=>calls.length===2);
 await tab.evaluate(value=>respond(1,{ok:true,data:value}),data('site-B','B own',20));await panel.getByRole('heading',{name:'B own text slot'}).waitFor();assert.match(await panel.innerText(),/Hozzárendelések: 0\/32 · 0 aktuális · 0 korábbi\/nem elérhető/);assert.match(await panel.innerText(),/Család: 1\/16 mezőhely/);
 const typeQuery=panel.locator('#componentFamilySlotKindSearch'),typeScope=panel.locator('#componentFamilySlotKindScope'),kind=panel.locator('#componentFamilySlotKind'),create=panel.locator('[data-slot-action="create"]'),clear=panel.locator('[data-slot-action="clear-slot-kind-filter"]');assert.equal(await kind.inputValue(),'plain-text');assert.equal(await create.isEnabled(),true);await typeQuery.fill('szegely mobil');await panel.getByText('3 / 26 mezőhelytípus').waitFor();assert.deepEqual(await kind.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)).then(a=>a.sort()),['mobile-border-color','mobile-border-style','mobile-border-width']);assert.equal(await kind.inputValue(),'');assert.equal(await create.isDisabled(),true);await kind.selectOption('mobile-border-style');assert.equal(await create.isEnabled(),true);await typeScope.selectOption('desktop');await panel.getByText('0 / 26 mezőhelytípus').waitFor();assert.equal(await kind.isDisabled(),true);assert.equal(await create.isDisabled(),true);await clear.click();await panel.getByText('26 / 26 mezőhelytípus').waitFor();assert.equal(await kind.isEnabled(),true);assert.equal(await kind.inputValue(),'');await kind.selectOption('plain-text');assert.equal(await create.isEnabled(),true);assert.equal(await tab.evaluate(()=>calls.length),2,'filtering is local and never posts');
 await tab.evaluate(value=>respond(0,{ok:true,data:value}),data('site-A','A secret',10));assert.ok(!(await panel.innerText()).includes('A secret'));
 await panel.locator('[data-slot-action="reload"]').click();await tab.waitForFunction(()=>calls.length===3);await tab.evaluate(()=>respond(2,{ok:false,error:{code:'COMPONENT_OWNER_CHANGED'}},409));await tab.waitForFunction(()=>errors.length===1);assert.equal(await panel.isVisible(),false);assert.ok(!(await panel.textContent()).includes('B own text slot'));
 assert.deepEqual(await tab.evaluate(()=>calls.map(r=>new URL(r.url,location.origin).searchParams.toString())),['expectedOwnerId=owner-A&expectedSiteId=site-A&familySlots=1','expectedOwnerId=owner-B&expectedSiteId=site-B&familySlots=1','expectedOwnerId=owner-B&expectedSiteId=site-B&familySlots=1']);
 assert.ok(await tab.evaluate(()=>calls.every(r=>!r.opts.method)));
});

test('portable family blueprint native narrow UI validates before explicit save and discards late file read on site switch',async t=>{
 const fixture=await launch(t,async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname==='/family-blueprint-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
    import {createComponentFamilyLibrary} from '/editor-v2/ui/component-family-library.js';
    window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};window.calls=[];
    window.family=createComponentFamilyLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onSelectComponent:()=>{},onFilterChange:()=>{},onAuthError:()=>{}});document.querySelector('#host').append(family.element);family.refresh();
    window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);
  }return staticFile(url.pathname,res);
 });
 const tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});await tab.goto(fixture.base+'/family-blueprint-fixture');const panel=tab.locator('#componentFamilyLibrary'),action=n=>panel.locator('[data-family-action="'+n+'"]'),uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const reg=(name,id)=>({version:1,revision:1,families:[{id:uid(id),name,axes:[{id:uid(id+1),label:'Méret',values:[{id:uid(id+2),label:'Kicsi'},{id:uid(id+3),label:'Nagy'}]}],members:[]}]});const rA=reg('Saját család A',10),rB=reg('Saját család B',20);
 await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',registry:value}}),rA);await panel.getByRole('heading',{name:'Család: Saját család A'}).waitFor();
 const [download]=await Promise.all([tab.waitForEvent('download'),action('export-blueprint').click()]);const blueprint=JSON.parse(await readFile(await download.path(),'utf8'));assert.deepEqual(blueprint,{format:'youfreely-component-family-blueprint',version:1,name:'Saját család A',axes:[{label:'Méret',values:['Kicsi','Nagy']}]});assert.equal(await tab.evaluate(()=>calls.length),1);
 const file=panel.locator('#componentFamilyBlueprintFile');await file.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...blueprint,ownerId:'A'}))});await panel.locator('#componentFamilyError').filter({hasText:'érvénytelen Youfreely családsablon'}).waitFor();assert.equal(await action('import-blueprint').count(),0);assert.equal(await tab.evaluate(()=>calls.length),1);
 // Delay the actual asynchronous file text read; switching tenants must drop
 // the stale preview before any save or private catalogue read is possible.
 await tab.evaluate(()=>{window.originalFileText=File.prototype.text;File.prototype.text=function(){return new Promise(resolve=>window.finishFile=resolve)}});
 await file.setInputFiles({name:'late.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(blueprint))});await tab.waitForFunction(()=>typeof finishFile==='function');await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};family.refresh()});await tab.waitForFunction(()=>calls.length===2);await tab.evaluate(value=>respond(1,{ok:true,data:{siteId:'site-B',registry:value}}),rB);await panel.getByRole('heading',{name:'Család: Saját család B'}).waitFor();await tab.evaluate(value=>{finishFile(JSON.stringify(value));File.prototype.text=originalFileText},blueprint);assert.equal(await action('import-blueprint').count(),0);assert.ok(!(await panel.innerText()).includes('Saját család A'));
 await file.setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(blueprint))});await panel.getByText('Ellenőrzött sablon: Saját család A · 1 tengely').waitFor();await panel.locator('#componentFamilyBlueprintName').fill('Új saját B');assert.equal(await tab.evaluate(()=>calls.length),2);
 const bounds=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,buttons:[...el.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(x=>x.getBoundingClientRect().height>0).map(x=>x.getBoundingClientRect().height)}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.buttons.every(h=>h>=43.5),JSON.stringify(bounds));await action('import-blueprint').click();await tab.waitForFunction(()=>calls.length===3);
 const body=await tab.evaluate(()=>JSON.parse(calls[2].opts.body));assert.equal(body.action,'family-registry-save');assert.equal(body.expectedOwnerId,'owner-B');assert.equal(body.expectedSiteId,'site-B');assert.equal(body.expectedRevision,1);assert.deepEqual(body.families[0],rB.families[0]);assert.equal(body.families[1].name,'Új saját B');assert.deepEqual(body.families[1].members,[]);assert.notEqual(body.families[1].id,rA.families[0].id);assert.notEqual(body.families[1].axes[0].id,rA.families[0].axes[0].id);
 await tab.evaluate(body=>respond(2,{ok:true,data:{siteId:'site-B',registry:{version:1,revision:2,families:body.families}}}),body);await panel.getByRole('heading',{name:'Család: Új saját B'}).waitFor();assert.equal(await action('import-blueprint').count(),0);
});

test('finite family combination native narrow UI pages 512 cells and preserves selected tuple through filter without saving',async t=>{
 const fixture=await launch(t,async(req,res)=>{const url=new URL(req.url,'http://localhost');if(url.pathname==='/family-matrix-fixture'){
   res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
    import {createComponentFamilyLibrary} from '/editor-v2/ui/component-family-library.js';window.calls=[];window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
    window.family=createComponentFamilyLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onSelectComponent:()=>{},onFilterChange:()=>{},onAuthError:()=>{}});document.querySelector('#host').append(family.element);family.refresh();
    window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
   </script>`);}return staticFile(url.pathname,res)});
 const tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});await tab.goto(fixture.base+'/family-matrix-fixture');const panel=tab.locator('#componentFamilyLibrary'),board=panel.locator('#componentFamilyCombinationMatrix'),action=n=>panel.locator('[data-family-action="'+n+'"]'),uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const axes=Array.from({length:3},(_,a)=>({id:uid(50+a),label:'Tengely '+a,values:Array.from({length:8},(_,v)=>({id:uid(100+a*8+v),label:'V '+v}))}));const coords=(a,b,c)=>[a,b,c].map((v,i)=>({axisId:axes[i].id,valueId:axes[i].values[v].id}));const family={id:uid(40),name:'Mátrix',axes,members:[{componentId:uid(1),coordinates:coords(0,0,0)},{componentId:uid(2),coordinates:coords(0,0,1)}]};const registry={version:1,revision:1,families:[family]};
 const items=[{id:uid(1),name:'Own active',revision:1,archivedAt:null},{id:uid(3),name:'Own free',revision:1,archivedAt:null}];await tab.evaluate(value=>{ctx.items=value;family.refresh()},items);await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',registry:value}}),registry);await board.locator(':scope > summary').click();assert.match(await board.locator(':scope > summary').textContent(),/1\/512 aktív · 510 üres · 1 nem elérhető/);assert.equal(await board.locator('[data-family-action="matrix-jump"]').count(),16);assert.equal(await board.locator('[data-matrix-state="unavailable"]').isDisabled(),true);
 await action('matrix-next').click();await board.getByText('Találat: 512 · 2/32. oldal').waitFor();await action('matrix-prev').click();await board.getByText('Találat: 512 · 1/32. oldal').waitFor();
 await board.locator('[data-matrix-state="empty"]').first().click();const assignment=()=>panel.locator('#componentFamilyCoordinate-0').inputValue();assert.equal(await assignment(),axes[0].values[0].id);assert.equal(await panel.locator('#componentFamilyCoordinate-2').inputValue(),axes[2].values[2].id);assert.equal(await action('set-member').isEnabled(),false);await panel.locator('#componentFamilyMemberSelect').selectOption(uid(3));assert.equal(await panel.locator('#componentFamilyCoordinate-2').inputValue(),axes[2].values[2].id);assert.equal(await action('set-member').isEnabled(),true);
 await board.locator('#componentFamilyMatrixAxis-0').selectOption(axes[0].values[4].id);await board.getByText('Találat: 64 · 1/4. oldal').waitFor();const matrixState=board.locator('#componentFamilyMatrixState');await matrixState.selectOption('occupied');await board.getByText('Találat: 0 · 1/1. oldal').waitFor();assert.equal(await tab.evaluate(()=>document.activeElement?.id),'componentFamilyMatrixState');assert.equal(await action('matrix-export').isDisabled(),true);assert.equal(await board.locator('[data-family-action=matrix-jump]').count(),0);assert.equal(await assignment(),axes[0].values[0].id);await action('matrix-clear').click();await board.getByText('Találat: 512 · 1/32. oldal').waitFor();assert.equal(await tab.evaluate(()=>document.activeElement?.id),'componentFamilyMatrixState');assert.equal(await matrixState.inputValue(),'all');assert.equal(await assignment(),axes[0].values[0].id);await board.locator('#componentFamilyMatrixAxis-0').selectOption(axes[0].values[4].id);await board.getByText('Találat: 64 · 1/4. oldal').waitFor();assert.equal(await assignment(),axes[0].values[0].id);assert.equal(await panel.locator('#componentFamilyMemberSelect').inputValue(),uid(3));assert.equal(await tab.evaluate(()=>calls.length),1);
 const bounds=await board.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,min:Math.min(...[...el.querySelectorAll('button:not([disabled]),select:not([disabled])')].map(e=>e.getBoundingClientRect().height))}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.min>=43.5,JSON.stringify(bounds));
 await action('set-member').click();await tab.waitForFunction(()=>calls.length===2);const payload=await tab.evaluate(()=>JSON.parse(calls[1].opts.body));assert.equal(payload.expectedRevision,1);assert.deepEqual(payload.families[0].members.at(-1),{componentId:uid(3),coordinates:coords(0,0,2)});assert.deepEqual(payload.families[0].members.slice(0,2),family.members);await tab.evaluate(value=>respond(1,{ok:true,data:{siteId:'site-A',registry:{version:1,revision:2,families:value.families}}}),payload);await panel.locator('#componentFamilyStatus').filter({hasText:'2. verzió'}).waitFor();assert.match(await board.locator(':scope > summary').textContent(),/2\/512 aktív · 509 üres · 1 nem elérhető/);
 await board.locator('#componentFamilyMatrixAxis-0').selectOption(axes[0].values[0].id);await board.getByText('Találat: 64 · 1/4. oldal').waitFor();await matrixState.selectOption('unavailable');await board.getByText('Találat: 1 · 1/1. oldal').waitFor();assert.equal(await board.locator('[data-matrix-state=unavailable]').isDisabled(),true);await matrixState.selectOption('all');await board.getByText('Találat: 64 · 1/4. oldal').waitFor();const saved={version:1,revision:2,families:payload.families};let downloads=0;tab.on('download',()=>downloads++);
 const download=tab.waitForEvent('download');await action('matrix-export').click();await tab.waitForFunction(()=>calls.length===3);await tab.evaluate(value=>respond(2,{ok:true,data:{siteId:'site-A',registry:value}}),saved);await tab.waitForFunction(()=>calls.length===4);await tab.evaluate(value=>respond(3,{ok:true,data:{items:value}}),items);await tab.waitForFunction(()=>calls.length===5);await tab.evaluate(value=>respond(4,{ok:true,data:{siteId:'site-A',registry:value}}),saved);const file=await download;const csv=await readFile(await file.path(),'utf8');assert.equal(file.suggestedFilename(),'youfreely-varians-lefedettseg.csv');assert.equal(csv.charCodeAt(0),0xfeff);assert.equal(csv.trimEnd().split('\r\n').length,65);assert.ok(csv.includes('"Own active"'));assert.ok(csv.includes('"Own free"'));assert.ok(csv.includes('"Nem elérhető";""'));assert.ok(!csv.includes(uid(1)));await panel.locator('#componentFamilyStatus').filter({hasText:'lefedettség letöltve'}).waitFor();
 // A changed active master catalog must not create even a stale CSV.
 await action('matrix-export').click();await tab.waitForFunction(()=>calls.length===6);await tab.evaluate(value=>respond(5,{ok:true,data:{siteId:'site-A',registry:value}}),saved);await tab.waitForFunction(()=>calls.length===7);await tab.evaluate(value=>respond(6,{ok:true,data:{items:value.slice(1)}}),items);await panel.locator('#componentFamilyError').filter({hasText:'nem ellenőrizhetők változatlanul'}).waitFor();assert.equal(downloads,1);
 // Switching Creator during the export invalidates the previously scoped read.
 await action('matrix-export').click();await tab.waitForFunction(()=>calls.length===8);await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};ctx.items=[];family.refresh()});await tab.waitForFunction(()=>calls.length===9);await tab.evaluate(value=>respond(8,{ok:true,data:{siteId:'site-B',registry:value}}),{version:1,revision:1,families:[{...family,id:uid(90),name:'Saját B',members:[]}]});await panel.getByRole('heading',{name:'Család: Saját B'}).waitFor();await tab.evaluate(value=>respond(7,{ok:true,data:{siteId:'site-A',registry:value}}),saved);await tab.locator('#componentFamilyStatus').waitFor();assert.equal(downloads,1);assert.equal(await tab.evaluate(()=>calls.filter(c=>c.opts.method==='POST').length),1);assert.equal(await tab.evaluate(()=>calls.length),9);
});

test('v2 family blueprint native narrow UI exports only metadata, rejects late dual catalogue and imports with explicit dual revision CAS',async t=>{
 const fixture=await launch(t,async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/family-v2-fixture'){
  res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
   import {createComponentFamilyLibrary} from '/editor-v2/ui/component-family-library.js';window.calls=[];window.events=0;window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
   window.family=createComponentFamilyLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onSelectComponent:()=>{},onFilterChange:()=>{},onBlueprintImported:()=>events++,onAuthError:()=>{}});document.querySelector('#host').append(family.element);family.refresh();
   window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
  </script>`);}return staticFile(u.pathname,res)});
 const tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});await tab.goto(fixture.base+'/family-v2-fixture');const panel=tab.locator('#componentFamilyLibrary'),action=n=>panel.locator('[data-family-action="'+n+'"]'),uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const catA={version:1,revision:1,families:[{id:uid(10),name:'A family',axes:[{id:uid(11),label:'Méret',values:[{id:uid(12),label:'Kicsi'},{id:uid(13),label:'Nagy'}]}],members:[]}]},slotsA={version:1,revision:3,families:[{familyId:uid(10),slots:[{id:uid(20),name:'Felirat',kind:'plain-text',bindings:[]},{id:uid(21),name:'Kerekítés',kind:'mobile-border-radius',bindings:[]}]}]};const catB={version:1,revision:0,families:[]},slotsB={version:1,revision:0,families:[]};
 await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',registry:value}}),catA);await panel.getByRole('heading',{name:'Család: A family'}).waitFor();
 const dl=tab.waitForEvent('download');await action('export-blueprint-v2').click();await tab.waitForFunction(()=>calls.length===2);await tab.evaluate(({catalog,registry})=>respond(1,{ok:true,data:{siteId:'site-A',catalog,registry}}),{catalog:catA,registry:slotsA});const download=await dl,bp=JSON.parse(await readFile(await download.path(),'utf8'));assert.deepEqual(bp,{format:'youfreely-component-family-blueprint',version:2,name:'A family',axes:[{label:'Méret',values:['Kicsi','Nagy']}],slots:[{name:'Felirat',kind:'plain-text'},{name:'Kerekítés',kind:'mobile-border-radius'}]});assert.ok(!JSON.stringify(bp).includes(uid(20)));assert.equal(await tab.evaluate(()=>calls.length),2);
 const file=panel.locator('#componentFamilyBlueprintFile');await file.setInputFiles({name:'invalid-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...bp,slots:[{...bp.slots[0],bindings:[]}]}))});await panel.locator('#componentFamilyError').filter({hasText:'érvénytelen Youfreely családsablon'}).waitFor();assert.equal(await action('import-blueprint').count(),0);
 await file.setInputFiles({name:'late-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bp))});await tab.waitForFunction(()=>calls.length===3);await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};family.refresh()});await tab.waitForFunction(()=>calls.length===4);await tab.evaluate(value=>respond(3,{ok:true,data:{siteId:'site-B',registry:value}}),catB);await panel.getByText('Még nincs variánscsalád.').waitFor();await tab.evaluate(({catalog,registry})=>respond(2,{ok:true,data:{siteId:'site-A',catalog,registry}}),{catalog:catA,registry:slotsA});assert.equal(await action('import-blueprint').count(),0);assert.ok(!(await panel.innerText()).includes('A family'));
 await file.setInputFiles({name:'valid-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bp))});await tab.waitForFunction(()=>calls.length===5);await tab.evaluate(({catalog,registry})=>respond(4,{ok:true,data:{siteId:'site-B',catalog,registry}}),{catalog:catB,registry:slotsB});await panel.getByText('2 üres mezőhely, kötés és mester nélkül').waitFor();await panel.locator('#componentFamilyBlueprintName').fill('B own copy');assert.equal(await tab.evaluate(()=>calls.length),5);
 const bounds=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,min:Math.min(...[...el.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height))}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.min>=43.5,JSON.stringify(bounds));
 await action('import-blueprint').click();await tab.waitForFunction(()=>calls.length===6);const requestBody=await tab.evaluate(()=>JSON.parse(calls[5].opts.body));assert.deepEqual(requestBody,{action:'family-blueprint-v2-import',expectedFamilyRevision:0,expectedSlotRevision:0,blueprint:bp,name:'B own copy',expectedOwnerId:'owner-B',expectedSiteId:'site-B'});
 const {planComponentFamilyBlueprintV2Import}=await import('../../public/editor-v2/core/component-family-blueprint.js');let n=100;const receipt=planComponentFamilyBlueprintV2Import(catB,slotsB,bp,'B own copy',{makeId:()=>uid(n++)});await tab.evaluate(value=>respond(5,{ok:true,data:{siteId:'site-B',...value}}),receipt);await panel.getByRole('heading',{name:'Család: B own copy'}).waitFor();assert.equal(await tab.evaluate(()=>events),1);assert.equal(await action('import-blueprint').count(),0);assert.equal(receipt.catalog.families[0].members.length,0);assert.ok(receipt.registry.families[0].slots.every(s=>s.bindings.length===0));
 await action('duplicate-blueprint').click();await tab.waitForFunction(()=>calls.length===7);await tab.evaluate(value=>respond(6,{ok:true,data:{siteId:'site-B',...value}}),receipt);await panel.getByText('Saját család üres szerkezeti másolata: B own copy · 1 tengely').waitFor();assert.equal(await panel.locator('#componentFamilyBlueprintName').inputValue(),'B own copy – másolat');assert.equal(await tab.evaluate(()=>calls.length),7);assert.equal(await panel.locator('#componentFamilyBlueprintName').evaluate(e=>e===document.activeElement),true);
 await action('cancel-blueprint').click();assert.equal(await action('import-blueprint').count(),0);assert.equal(await tab.evaluate(()=>calls.length),7);
 await action('duplicate-blueprint').click();await tab.waitForFunction(()=>calls.length===8);await tab.evaluate(()=>{ctx.scope={ownerId:'owner-C',siteId:'site-C'};family.refresh()});await tab.waitForFunction(()=>calls.length===9);
 const catC={version:1,revision:1,families:[{...catA.families[0],id:uid(50),name:'Own no slots'}]};await tab.evaluate(value=>respond(8,{ok:true,data:{siteId:'site-C',registry:value}}),catC);await panel.getByRole('heading',{name:'Család: Own no slots'}).waitFor();await tab.evaluate(value=>respond(7,{ok:true,data:{siteId:'site-B',...value}}),receipt);assert.equal(await action('import-blueprint').count(),0);
 await action('duplicate-blueprint').click();await tab.waitForFunction(()=>calls.length===10);await tab.evaluate(value=>respond(9,{ok:true,data:{siteId:'site-C',catalog:value,registry:{version:1,revision:0,families:[]}}}),catC);await panel.getByText('Saját család üres szerkezeti másolata: Own no slots · 1 tengely').waitFor();assert.equal(await tab.evaluate(()=>calls.length),10);assert.equal(await panel.locator('#componentFamilyBlueprintName').inputValue(),'Own no slots – másolat');await action('import-blueprint').click();await tab.waitForFunction(()=>calls.length===11);const fallback=await tab.evaluate(()=>JSON.parse(calls[10].opts.body));assert.equal(fallback.action,'family-registry-save');assert.equal(fallback.expectedRevision,1);assert.equal(fallback.expectedSiteId,'site-C');assert.equal(fallback.families[1].name,'Own no slots – másolat');assert.deepEqual(fallback.families[1].members,[]);await tab.evaluate(value=>respond(10,{ok:true,data:{siteId:'site-C',registry:{version:1,revision:2,families:value.families}}}),fallback);await panel.getByRole('heading',{name:'Család: Own no slots – másolat'}).waitFor();assert.equal(await action('import-blueprint').count(),0);

 await action('duplicate-blueprint').click();await tab.waitForFunction(()=>calls.length===12);await tab.evaluate(value=>respond(11,{ok:true,data:{siteId:'site-C',catalog:{version:1,revision:2,families:value.families},registry:{version:1,revision:0,families:[]}}}),fallback);await panel.getByText('Saját család üres szerkezeti másolata: Own no slots – másolat · 1 tengely').waitFor();
 await action('reload').click();await tab.waitForFunction(()=>calls.length===13);await tab.evaluate(value=>respond(12,{ok:true,data:{siteId:'site-C',registry:{version:1,revision:3,families:value.families}}}),fallback);await panel.locator('#componentFamilyStatus').filter({hasText:'3. katalógusverzió'}).waitFor();assert.equal(await action('import-blueprint').isDisabled(),true);assert.equal(await tab.evaluate(()=>calls.length),13);

});

test('one-master slot map native narrow UI stages explicit assignments once and drops stale master/site responses',async t=>{
 const fixture=await launch(t,async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/master-map-fixture'){
  res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
  import {createComponentFamilySlotLibrary} from '/editor-v2/ui/component-family-slot-library.js';window.calls=[];window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
  window.panel=createComponentFamilySlotLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onAuthError:()=>{}});document.querySelector('#host').append(panel.element);
  window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));panel.refresh();
  </script>`);}return staticFile(u.pathname,res)});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0'),tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true}),panel=tab.locator('#componentFamilySlotLibrary'),action=n=>panel.locator('[data-slot-action="'+n+'"]');
 const document=createDocument(createPage({id:'map-page',name:'Own',slug:'own'}),{modern:true});document.siteId='site-A';const model=createEditorState(document),root=activePage(model).rootId;
 execute(model,{type:'element.add',payload:{type:'link',parentId:root,authored:true,name:'Own link',props:{text:'own',href:'/p/test',target:'_self'}}});const nodeId=model.selection.primaryId,snapshot=validateLibrarySnapshot(captureEditorBlock(model.document,nodeId),'site-A'),master={id:uid(1),revision:2,archivedAt:null,name:snapshot.name,snapshot};
 const family={id:uid(10),name:'Own A',axes:[{id:uid(11),label:'Size',values:[{id:uid(12),label:'Small'},{id:uid(13),label:'Large'}]}],members:[{componentId:master.id,coordinates:[{axisId:uid(11),valueId:uid(12)}]}]},catalog={version:1,revision:1,families:[family]};
 const registry={version:1,revision:2,families:[{familyId:family.id,slots:[{id:uid(20),name:'Text',kind:'plain-text',bindings:[{componentId:master.id,masterRevision:1,nodeId:'old-link',nodeType:'link',field:'text'}]},{id:uid(21),name:'URL',kind:'link-url',bindings:[]},{id:uid(22),name:'Phone weight',kind:'mobile-font-weight',bindings:[]}]}]};
 await tab.goto(fixture.base+'/master-map-fixture');await tab.evaluate(value=>{ctx.items=[value];panel.refresh()},master);await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',...value}}),{catalog,registry});
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===2);await tab.evaluate(value=>respond(1,{ok:true,data:value}),master);
 const row=id=>panel.locator('[data-slot-map-id="'+id+'"]');await row(uid(20)).waitFor();assert.equal(await row(uid(22)).isDisabled(),true);assert.equal(await action('bind-master-map').isDisabled(),true);
 const ids=await row(uid(20)).locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await row(uid(20)).selectOption(ids[0]);await row(uid(21)).selectOption(ids[0]);assert.equal(await tab.evaluate(()=>calls.length),2);assert.equal(await action('bind-master-map').isEnabled(),true);
 const bounds=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,min:Math.min(...[...el.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height))}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.min>=43.5,JSON.stringify(bounds));
 await action('bind-master-map').click();await tab.waitForFunction(()=>calls.length===3);const body=await tab.evaluate(()=>JSON.parse(calls[2].opts.body));assert.equal(body.action,'family-slots-save');assert.equal(body.expectedRevision,2);assert.equal(body.expectedFamilyRevision,1);assert.equal(body.expectedSiteId,'site-A');const after=body.families[0].slots;assert.deepEqual(after[0].bindings[0],registry.families[0].slots[0].bindings[0]);assert.equal(after[0].bindings[1].masterRevision,2);assert.equal(after[1].bindings.length,1);assert.deepEqual(after[2],registry.families[0].slots[2]);await tab.evaluate(value=>respond(2,{ok:true,data:{siteId:'site-A',catalog:value.catalog,registry:{version:1,revision:3,families:value.families}}}),{catalog,families:body.families});await panel.locator('#componentFamilySlotStatus').filter({hasText:'3. verzió'}).waitFor();
 const coverage=panel.locator('#componentFamilySlotCoverage');await coverage.locator(':scope > summary').click();await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===4);await tab.evaluate(value=>respond(3,{ok:true,data:value}),master);await panel.locator('#componentFamilySlotStatus').filter({hasText:'Ellenőrzés kész'}).waitFor();await coverage.locator('[data-coverage-master="'+master.id+'"] > summary').click();assert.equal(await coverage.locator('[data-coverage-verification="verified"]').count(),2);assert.equal(await coverage.locator('[data-coverage-verification="no-layer"]').count(),1);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);
 await tab.evaluate(value=>{ctx.items=[{...value,revision:3}];panel.refresh()},master);assert.equal(await coverage.locator('[data-coverage-verification]').count(),0);await tab.evaluate(value=>{ctx.items=[value];panel.refresh()},master);
 await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===5);await action('cancel-coverage').click();await tab.evaluate(value=>respond(4,{ok:true,data:value}),master);await panel.locator('#componentFamilySlotStatus').filter({hasText:'Az ellenőrzés elvetve'}).waitFor();assert.equal(await coverage.locator('[data-coverage-verification]').count(),0);
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===6);await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};ctx.items=[];panel.refresh()});await tab.waitForFunction(()=>calls.length===7);await tab.evaluate(()=>respond(6,{ok:true,data:{siteId:'site-B',catalog:{version:1,revision:0,families:[]},registry:{version:1,revision:0,families:[]}}}));await panel.getByText('Előbb hozz létre egy komponens-variánscsaládot.').waitFor();await tab.evaluate(value=>respond(5,{ok:true,data:value}),master);assert.equal(await action('bind-master-map').count(),0);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);
 await tab.evaluate(value=>{ctx.scope={ownerId:'owner-A',siteId:'site-A'};ctx.items=[value];panel.refresh()},master);await tab.waitForFunction(()=>calls.length===8);await tab.evaluate(value=>respond(7,{ok:true,data:{siteId:'site-A',catalog:value.catalog,registry:{version:1,revision:3,families:value.families}}}),{catalog,families:body.families});
 const coverageAgain=panel.locator('#componentFamilySlotCoverage');await coverageAgain.locator(':scope > summary').click();await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===9);
 await tab.evaluate(()=>{ctx.scope={ownerId:'owner-C',siteId:'site-C'};ctx.items=[];panel.refresh()});await tab.waitForFunction(()=>calls.length===10);await tab.evaluate(()=>respond(9,{ok:true,data:{siteId:'site-C',catalog:{version:1,revision:0,families:[]},registry:{version:1,revision:0,families:[]}}}));await panel.getByText('Előbb hozz létre egy komponens-variánscsaládot.').waitFor();await tab.evaluate(value=>respond(8,{ok:true,data:value}),master);assert.equal(await panel.locator('[data-coverage-verification]').count(),0);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);

});

test('authored container surface slot map native narrow UI uses exact background and radius and excludes inherited typography',async t=>{
 const fixture=await launch(t,async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/surface-map-fixture'){
  res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
  import {createComponentFamilySlotLibrary} from '/editor-v2/ui/component-family-slot-library.js';window.calls=[];window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
  window.panel=createComponentFamilySlotLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onAuthError:()=>{}});document.querySelector('#host').append(panel.element);
  window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));panel.refresh();
  </script>`);}return staticFile(u.pathname,res)});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0'),tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true}),panel=tab.locator('#componentFamilySlotLibrary'),action=n=>panel.locator('[data-slot-action="'+n+'"]');
 const document=createDocument(createPage({id:'map-page',name:'Own',slug:'own'}),{modern:true});document.siteId='site-A';const model=createEditorState(document),root=activePage(model).rootId;
 execute(model,{type:'element.add',payload:{type:'container',parentId:root,authored:true,name:'Own card'}});const nodeId=model.selection.primaryId;execute(model,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:{backgroundColor:'#112233'}}});execute(model,{type:'responsive.set',payload:{nodeId,device:'mobile',patch:{borderRadius:'24px'}}});const snapshot=validateLibrarySnapshot(captureEditorBlock(model.document,nodeId),'site-A'),master={id:uid(1),revision:2,archivedAt:null,name:snapshot.name,snapshot};
 const family={id:uid(10),name:'Own A',axes:[{id:uid(11),label:'Size',values:[{id:uid(12),label:'Small'},{id:uid(13),label:'Large'}]}],members:[{componentId:master.id,coordinates:[{axisId:uid(11),valueId:uid(12)}]}]},catalog={version:1,revision:1,families:[family]};
 const registry={version:1,revision:2,families:[{familyId:family.id,slots:[{id:uid(20),name:'Background',kind:'desktop-background-color',bindings:[{componentId:master.id,masterRevision:1,nodeId:'old-container',nodeType:'container',field:'desktop-background-color'}]},{id:uid(21),name:'Radius',kind:'mobile-border-radius',bindings:[]},{id:uid(22),name:'Phone weight',kind:'mobile-font-weight',bindings:[]}]}]};
 await tab.goto(fixture.base+'/surface-map-fixture');await tab.evaluate(value=>{ctx.items=[value];panel.refresh()},master);await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',...value}}),{catalog,registry});
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===2);await tab.evaluate(value=>respond(1,{ok:true,data:value}),master);
 const row=id=>panel.locator('[data-slot-map-id="'+id+'"]');await row(uid(20)).waitFor();assert.equal(await row(uid(22)).isDisabled(),true);assert.equal(await action('bind-master-map').isDisabled(),true);
 const ids=await row(uid(20)).locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await row(uid(20)).selectOption(ids[0]);await row(uid(21)).selectOption(ids[0]);assert.equal(await tab.evaluate(()=>calls.length),2);assert.equal(await action('bind-master-map').isEnabled(),true);
 const bounds=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,min:Math.min(...[...el.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height))}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.min>=43.5,JSON.stringify(bounds));
 await action('bind-master-map').click();await tab.waitForFunction(()=>calls.length===3);const body=await tab.evaluate(()=>JSON.parse(calls[2].opts.body));assert.equal(body.action,'family-slots-save');assert.equal(body.expectedRevision,2);assert.equal(body.expectedFamilyRevision,1);assert.equal(body.expectedSiteId,'site-A');const after=body.families[0].slots;assert.deepEqual(after[0].bindings[0],registry.families[0].slots[0].bindings[0]);assert.equal(after[0].bindings[1].masterRevision,2);assert.equal(after[1].bindings.length,1);assert.deepEqual(after[2],registry.families[0].slots[2]);await tab.evaluate(value=>respond(2,{ok:true,data:{siteId:'site-A',catalog:value.catalog,registry:{version:1,revision:3,families:value.families}}}),{catalog,families:body.families});await panel.locator('#componentFamilySlotStatus').filter({hasText:'3. verzió'}).waitFor();
 const coverage=panel.locator('#componentFamilySlotCoverage');await coverage.locator(':scope > summary').click();await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===4);await tab.evaluate(value=>respond(3,{ok:true,data:value}),master);await panel.locator('#componentFamilySlotStatus').filter({hasText:'Ellenőrzés kész'}).waitFor();await coverage.locator('[data-coverage-master="'+master.id+'"] > summary').click();assert.equal(await coverage.locator('[data-coverage-verification="verified"]').count(),2);assert.equal(await coverage.locator('[data-coverage-verification="no-layer"]').count(),1);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);
 await tab.evaluate(value=>{ctx.items=[{...value,revision:3}];panel.refresh()},master);assert.equal(await coverage.locator('[data-coverage-verification]').count(),0);await tab.evaluate(value=>{ctx.items=[value];panel.refresh()},master);
 await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===5);await action('cancel-coverage').click();await tab.evaluate(value=>respond(4,{ok:true,data:value}),master);await panel.locator('#componentFamilySlotStatus').filter({hasText:'Az ellenőrzés elvetve'}).waitFor();assert.equal(await coverage.locator('[data-coverage-verification]').count(),0);
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===6);await tab.evaluate(()=>{ctx.scope={ownerId:'owner-B',siteId:'site-B'};ctx.items=[];panel.refresh()});await tab.waitForFunction(()=>calls.length===7);await tab.evaluate(()=>respond(6,{ok:true,data:{siteId:'site-B',catalog:{version:1,revision:0,families:[]},registry:{version:1,revision:0,families:[]}}}));await panel.getByText('Előbb hozz létre egy komponens-variánscsaládot.').waitFor();await tab.evaluate(value=>respond(5,{ok:true,data:value}),master);assert.equal(await action('bind-master-map').count(),0);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);
 await tab.evaluate(value=>{ctx.scope={ownerId:'owner-A',siteId:'site-A'};ctx.items=[value];panel.refresh()},master);await tab.waitForFunction(()=>calls.length===8);await tab.evaluate(value=>respond(7,{ok:true,data:{siteId:'site-A',catalog:value.catalog,registry:{version:1,revision:3,families:value.families}}}),{catalog,families:body.families});
 const coverageAgain=panel.locator('#componentFamilySlotCoverage');await coverageAgain.locator(':scope > summary').click();await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===9);
 await tab.evaluate(()=>{ctx.scope={ownerId:'owner-C',siteId:'site-C'};ctx.items=[];panel.refresh()});await tab.waitForFunction(()=>calls.length===10);await tab.evaluate(()=>respond(9,{ok:true,data:{siteId:'site-C',catalog:{version:1,revision:0,families:[]},registry:{version:1,revision:0,families:[]}}}));await panel.getByText('Előbb hozz létre egy komponens-variánscsaládot.').waitFor();await tab.evaluate(value=>respond(8,{ok:true,data:value}),master);assert.equal(await panel.locator('[data-coverage-verification]').count(),0);assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);

});

test('native 280px sixteen-slot family maps all explicit fields once and retains safe catalog cap',async t=>{
 const fixture=await launch(t,async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/capacity-map'){
 res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor-v2/component-library.css"><div id="host" class="component-library" style="width:220px"></div><script type="module">
 import {createComponentFamilySlotLibrary} from '/editor-v2/ui/component-family-slot-library.js';window.calls=[];window.ctx={active:true,archiveView:false,scope:{ownerId:'owner-A',siteId:'site-A'},items:[],listAvailable:true};
 window.panel=createComponentFamilySlotLibrary({getContext:()=>ctx,fetcher:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),onAuthError:()=>{}});document.querySelector('#host').append(panel.element);
 window.respond=(index,data,status=200)=>calls[index].resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));panel.refresh();
 </script>`);}return staticFile(u.pathname,res)});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0'),tab=await fixture.browser.newPage({viewport:{width:280,height:844},isMobile:true,hasTouch:true}),panel=tab.locator('#componentFamilySlotLibrary'),action=n=>panel.locator('[data-slot-action="'+n+'"]');
 const document=createDocument(createPage({id:'cap',name:'Own',slug:'own'}),{modern:true});document.siteId='site-A';const model=createEditorState(document),root=activePage(model).rootId;
 execute(model,{type:'element.add',payload:{type:'link',parentId:root,authored:true,name:'Own link',props:{text:'own',href:'/p/test',target:'_self'}}});const nodeId=model.selection.primaryId;
 for(const device of ['desktop','tablet','mobile'])execute(model,{type:'responsive.set',payload:{nodeId,device,patch:{color:'#112233',backgroundColor:'#445566',fontSize:'24px',borderRadius:'8px',fontWeight:'700'}}});
 const snapshot=validateLibrarySnapshot(captureEditorBlock(model.document,nodeId),'site-A'),master={id:uid(1),revision:2,archivedAt:null,name:snapshot.name,snapshot},family={id:uid(10),name:'Own A',axes:[{id:uid(11),label:'Size',values:[{id:uid(12),label:'Small'},{id:uid(13),label:'Large'}]}],members:[{componentId:master.id,coordinates:[{axisId:uid(11),valueId:uid(12)}]}]},catalog={version:1,revision:1,families:[family]};
 const {FAMILY_SLOT_KINDS}=await import('../../public/editor-v2/core/component-family-slot-fields.js'),kinds=FAMILY_SLOT_KINDS.filter(k=>k!=='link-url'&&!['-border-color','-border-width','-border-style'].some(t=>k.endsWith(t))),registry={version:1,revision:1,families:[{familyId:family.id,slots:kinds.map((kind,i)=>({id:uid(20+i),name:kind,kind,bindings:[]}))}]};
 await tab.goto(fixture.base+'/capacity-map');await tab.evaluate(value=>{ctx.items=[value];panel.refresh()},master);await panel.locator(':scope > summary').click();await tab.waitForFunction(()=>calls.length===1);await tab.evaluate(value=>respond(0,{ok:true,data:{siteId:'site-A',...value}}),{catalog,registry});assert.equal(await action('create').isDisabled(),true);for(const [kind,label] of [['desktop-border-color','Asztali szegélyszín (HEX)'],['tablet-border-color','Tablet szegélyszín (HEX)'],['mobile-border-color','Telefonos szegélyszín (HEX)'],['desktop-border-width','Asztali szegélyvastagság (0–128 px)'],['tablet-border-width','Tablet szegélyvastagság (0–128 px)'],['mobile-border-width','Telefonos szegélyvastagság (0–128 px)'],['desktop-border-style','Asztali szegélystílus (öt választás)'],['tablet-border-style','Tablet szegélystílus (öt választás)'],['mobile-border-style','Telefonos szegélystílus (öt választás)']])assert.equal(await panel.locator('#componentFamilySlotKind option[value="'+kind+'"]').textContent(),label);assert.match(await panel.innerText(),/Család: 16\/16 mezőhely/);
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===2);await tab.evaluate(value=>respond(1,{ok:true,data:value}),master);
 const rows=panel.locator('[data-slot-map-id]');await rows.first().waitFor();assert.equal(await rows.count(),16);assert.equal(await action('bind-master-map').isDisabled(),true);
 for(const slot of registry.families[0].slots){const row=panel.locator('[data-slot-map-id="'+slot.id+'"]');assert.deepEqual(await row.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)),[nodeId]);}
 const quick=panel.locator('#componentFamilySlotQuickLayer');assert.equal(await action('stage-layer-map').isDisabled(),true);await quick.selectOption(nodeId);await action('stage-layer-map').click();await panel.getByText('16 új kiválasztás · 0 ütközés vagy korlát miatt kihagyva. Még nincs mentés.').waitFor();assert.equal(await action('bind-master-map').isEnabled(),true);assert.equal(await tab.evaluate(()=>calls.length),2);assert.ok((await rows.evaluateAll(es=>es.map(e=>e.value))).every(v=>v===nodeId));
 const mapFilter=panel.locator('#componentFamilySlotMapFilter'),mapQuery=panel.locator('#componentFamilySlotMapSearch');await mapQuery.fill('nincs ilyen mezőhely');await panel.getByText('0 / 16 mezőhely látható · 16 kijelölés rejtett; mentés előtt tekintsd át.').waitFor();assert.equal(await action('bind-master-map').isDisabled(),true);assert.equal(await action('review-master-map').isEnabled(),true);assert.equal(await tab.evaluate(()=>calls.length),2);await action('review-master-map').click();await panel.getByText('16 / 16 mezőhely látható').waitFor();assert.equal(await mapFilter.inputValue(),'staged');assert.equal(await action('bind-master-map').isEnabled(),true);await mapFilter.selectOption('all');
 await action('clear-master-map').click();assert.ok((await rows.evaluateAll(es=>es.map(e=>e.value))).every(v=>v===''));assert.equal(await action('bind-master-map').isDisabled(),true);assert.equal(await tab.evaluate(()=>calls.length),2);
 await rows.first().selectOption(nodeId);await action('stage-layer-map').click();await panel.getByText('15 új kiválasztás · 0 ütközés vagy korlát miatt kihagyva. Még nincs mentés.').waitFor();assert.ok((await rows.evaluateAll(es=>es.map(e=>e.value))).every(v=>v===nodeId));assert.equal(await action('bind-master-map').isEnabled(),true);assert.equal(await tab.evaluate(()=>calls.length),2);
 const bounds=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,min:Math.min(...[...el.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height))}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.min>=43.5,JSON.stringify(bounds));
 await action('bind-master-map').click();await tab.waitForFunction(()=>calls.length===3);const body=await tab.evaluate(()=>JSON.parse(calls[2].opts.body));assert.equal(body.action,'family-slots-save');assert.equal(body.expectedRevision,1);assert.equal(body.families[0].slots.length,16);assert.ok(body.families[0].slots.every(s=>s.bindings.length===1&&s.bindings[0].masterRevision===2));
 await tab.evaluate(value=>respond(2,{ok:true,data:{siteId:'site-A',catalog:value.catalog,registry:{version:1,revision:2,families:value.families}}}),{catalog,families:body.families});await panel.locator('#componentFamilySlotStatus').filter({hasText:'2. verzió'}).waitFor();assert.equal(await action('create').isDisabled(),true);
 const coverage=panel.locator('#componentFamilySlotCoverage');await coverage.locator(':scope > summary').click();await action('verify-coverage').click();await tab.waitForFunction(()=>calls.length===4);await tab.evaluate(value=>respond(3,{ok:true,data:value}),master);await coverage.getByText('Ellenőrzött: 16 · inkompatibilis: 0 · hozzárendelhető: 0 · nincs kompatibilis réteg: 0').waitFor();assert.equal(await tab.evaluate(()=>calls.filter(x=>x.opts.method==='POST').length),1);
 // New exact fixture catalog: saved text mapping, a duplicate field, one manual choice and one available choice.
 const saved=body.families[0].slots.find(s=>s.kind==='plain-text'),duplicate={id:uid(90),name:'Duplicate text',kind:'plain-text',bindings:[]},manual={id:uid(91),name:'Manual desktop',kind:'desktop-text-color',bindings:[]},automatic={id:uid(92),name:'Quick mobile',kind:'mobile-text-color',bindings:[]};
 const conflictRegistry={version:1,revision:3,families:[{familyId:family.id,slots:[saved,duplicate,manual,automatic]}]};await action('reload').click();await tab.waitForFunction(()=>calls.length===5);await tab.evaluate(value=>respond(4,{ok:true,data:{siteId:'site-A',...value}}),{catalog,registry:conflictRegistry});
 await panel.locator('#componentFamilySlotMapMaster').selectOption(master.id);await action('load-master-map').click();await tab.waitForFunction(()=>calls.length===6);await tab.evaluate(value=>respond(5,{ok:true,data:value}),master);
 const rowFor=slot=>panel.locator('[data-slot-map-id="'+slot.id+'"]');await rowFor(manual).selectOption(nodeId);await panel.locator('#componentFamilySlotQuickLayer').selectOption(nodeId);await action('stage-layer-map').click();await panel.getByText('1 új kiválasztás · 1 ütközés vagy korlát miatt kihagyva. Még nincs mentés.').waitFor();
 assert.equal(await rowFor(saved).inputValue(),'');assert.equal(await rowFor(duplicate).inputValue(),'');assert.equal(await rowFor(manual).inputValue(),nodeId);assert.equal(await rowFor(automatic).inputValue(),nodeId);assert.equal(await tab.evaluate(()=>calls.length),6);await panel.locator('#componentFamilySlotMapFilter').selectOption('current');await panel.getByText('1 / 4 mezőhely látható · 2 kijelölés rejtett; mentés előtt tekintsd át.').waitFor();assert.equal(await action('bind-master-map').isDisabled(),true);await action('review-master-map').click();await panel.getByText('2 / 4 mezőhely látható').waitFor();assert.equal(await action('bind-master-map').isEnabled(),true);assert.equal(await tab.evaluate(()=>calls.length),6);await action('bind-master-map').click();await tab.waitForFunction(()=>calls.length===7);const second=await tab.evaluate(()=>JSON.parse(calls[6].opts.body));assert.equal(second.expectedRevision,3);assert.deepEqual(second.families[0].slots[0],saved);assert.deepEqual(second.families[0].slots[1],duplicate);assert.ok(second.families[0].slots.slice(2).every(s=>s.bindings.length===1));
});
