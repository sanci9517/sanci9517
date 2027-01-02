import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const publicRoot=resolve(import.meta.dirname,'../../public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate,message){for(let i=0;i<80;i++){if(await predicate())return;await delay(50)}assert.fail(message)}

function treePage(id,name,{deep=0}={}){
  // Page IDs may contain underscores; public route slugs are canonical hyphenated values.
  const page=createPage({id,name,slug:id.replaceAll('_','-')});
  const root=page.nodes[page.rootId];
  const section=createNode(NODE_TYPES.CONTAINER,{name:`${name} sekció`,parentId:root.id});
  const leaf=createNode(NODE_TYPES.TEXT,{name:`${name} szöveg`,parentId:section.id,props:{text:'Tartalom'}});
  root.children.push(section.id);section.children.push(leaf.id);page.nodes[section.id]=section;page.nodes[leaf.id]=leaf;
  const empty=createNode(NODE_TYPES.CONTAINER,{name:`${name} üres`,parentId:root.id});root.children.push(empty.id);page.nodes[empty.id]=empty;
  let parent=section;
  for(let index=0;index<deep;index++){
    const child=createNode(NODE_TYPES.CONTAINER,{name:`Mély ${index+1}`,parentId:parent.id});
    parent.children.push(child.id);page.nodes[child.id]=child;parent=child;
  }
  return {page,section,leaf,empty,deepest:parent,deep};
}

function startServer({failLayerWrites=false,seedPreferences={},deep=36,secondDeep=0,firstSiblings=0,holdFirstLayerWrite=false,structured=false,firstLeafId=null,firstLeafText='Tartalom',crossPageReference=false,manyCrossPageReferences=0,crossPageSocialReference=false,omitFirstAnchor=false,stalePageCatalog=false,pageInventoryFailurePageId=null,verifiedRouteOrigins=[],siteNavigationReferences=false,creatorWorkspace=false,navigationFailurePlacement=null,navigationMissingPublishedPlacement=null,firstGroupStyle=null,namedPropertyGroupPresetsFixture=false,workspacePreferenceDelayMs=0}={}){
  const first=treePage('page_first','Első oldal',{deep});
  if(firstGroupStyle)first.section.style={...first.section.style,...firstGroupStyle};
  const second=treePage('page_second','Második oldal',{deep:secondDeep});
  if(creatorWorkspace){first.page.slug='kezdolap';second.page.slug='naplo'}
  if(crossPageReference||crossPageSocialReference){first.page.slug=creatorWorkspace?'kezdolap':'first-page';if(!omitFirstAnchor)first.section.accessibility={...(first.section.accessibility||{}),id:'usage-anchor'};}
  for(let index=0;index<firstSiblings;index++){
    const node=createNode(NODE_TYPES.TEXT,{name:`Lista elem ${String(index+1).padStart(4,'0')}`,parentId:first.page.rootId,props:{text:`Elem ${index+1}`}});
    first.page.nodes[node.id]=node;first.page.nodes[first.page.rootId].children.push(node.id);
  }
  if(firstLeafId){const oldId=first.leaf.id;delete first.page.nodes[oldId];first.leaf.id=firstLeafId;first.page.nodes[firstLeafId]=first.leaf;first.section.children=first.section.children.map(id=>id===oldId?firstLeafId:id)}
  first.leaf.props.text=firstLeafText;
  let crossPageLink=null;
  let crossPageSocial=null;
  if(crossPageReference){
    crossPageLink=createNode(NODE_TYPES.LINK,{name:'Másik oldal hivatkozása',parentId:second.page.nodes[second.page.rootId].id,props:{text:'Ugrás a célhoz',href:'/p/first-page#usage-anchor'}});
    second.page.nodes[crossPageLink.id]=crossPageLink;second.page.nodes[second.page.rootId].children.push(crossPageLink.id);
  }
  for(let i=0;i<manyCrossPageReferences;i++){const node=createNode(NODE_TYPES.LINK,{name:`Tömeges útvonal ${String(i+1).padStart(3,'0')}`,parentId:second.page.rootId,props:{text:'Ugrás a célhoz',href:'/p/first-page?secret=hidden#usage-anchor'}});second.page.nodes[node.id]=node;second.page.nodes[second.page.rootId].children.push(node.id);}
  if(crossPageSocialReference){
    crossPageSocial=createNode(NODE_TYPES.SOCIAL,{name:'Weboldal közösségi hivatkozása',parentId:second.page.rootId,props:{socialLinks:{version:1,variant:'pills',layout:'wrap',showIcons:true,items:[{id:'website-target',platform:'website',label:'Céloldal',href:'/p/first-page#usage-anchor',newWindow:false}]}}});
    second.page.nodes[crossPageSocial.id]=crossPageSocial;second.page.nodes[second.page.rootId].children.push(crossPageSocial.id);
  }
  if(structured){
    const table=createNode(NODE_TYPES.TABLE,{name:'Strukturált táblázat',parentId:first.section.id,metadata:{contentVersion:1},props:{caption:'Márka',rows:[['Márka','Más'],['Adat','Márka']],header:true}});
    first.page.nodes[table.id]=table;first.section.children.push(table.id);first.table=table;
  }
  const document=createDocument(first.page);document.pages[second.page.id]=second.page;
  const draft=structuredClone(document),published=structuredClone(document),pageCatalogSnapshot=structuredClone(document),saveWrites=[];
  if(stalePageCatalog&&crossPageLink){delete pageCatalogSnapshot.pages[second.page.id].nodes[crossPageLink.id];pageCatalogSnapshot.pages[second.page.id].nodes[second.page.rootId].children=pageCatalogSnapshot.pages[second.page.id].nodes[second.page.rootId].children.filter(id=>id!==crossPageLink.id)}
  const layerWrites=[];let releaseFirstLayerWrite;
  const firstLayerWriteGate=new Promise(resolve=>{releaseFirstLayerWrite=resolve});
  const preferences=new Map(Object.entries(seedPreferences).map(([userId,value])=>[userId,structuredClone(value)]));
  const getUser=req=>{const match=String(req.headers.cookie||'').match(/(?:^|;\s*)test_user=([^;]+)/);return decodeURIComponent(match?.[1]||'user-a')};
  const defaults=()=>({version:1,paletteFavoriteTypes:[],workspace:null,layerTreeByPage:{},...(namedPropertyGroupPresetsFixture?{namedPropertyGroupPresets:[],namedStylePresets:[],namedResponsiveStylePresets:[]}:{}),revisions:{paletteFavoriteTypes:0,workspace:0,layerTreeByPage:0,...(namedPropertyGroupPresetsFixture?{namedPropertyGroupPresets:0,namedStylePresets:0,namedResponsiveStylePresets:0}:{})}});
  const getPreferences=user=>{if(!preferences.has(user))preferences.set(user,defaults());return preferences.get(user)};
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),user=getUser(req);
    if(creatorWorkspace&&url.pathname.startsWith('/creator/tina/')){
      const suffix=url.pathname.slice('/creator/tina/'.length);
      const aliases={session:'/api/auth/session',pages:'/api/admin/pages','page-management':'/api/admin/pages',document:'/api/admin/editor',navigation:'/api/admin/navigation','editor-preferences':'/api/admin/editor/preferences'};
      if(suffix==='editor'){url.pathname='/editor-v2/index.html'}else if(aliases[suffix])url.pathname=aliases[suffix];
    }
    const json=(value,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.end(JSON.stringify(value))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:user}}});
    if(url.pathname==='/api/admin/editor/preferences'){
      const current=getPreferences(user);
      if(req.method==='GET')return json({ok:true,data:{...structuredClone(current),...(namedPropertyGroupPresetsFixture?{ownerUserId:user}:{})}});
      if(req.method==='PUT'){
        let body='';for await(const chunk of req)body+=chunk;const patch=JSON.parse(body);
        if(Object.hasOwn(patch,'workspace')&&workspacePreferenceDelayMs>0)await delay(workspacePreferenceDelayMs);
        if(patch.ownerUserId!==user)return json({ok:false,error:{code:'PREFERENCES_OWNER_CHANGED'}},409);
        if(namedPropertyGroupPresetsFixture&&Object.hasOwn(patch,'namedPropertyGroupPresets')){
          if(patch.baseRevisions?.namedPropertyGroupPresets!==current.revisions.namedPropertyGroupPresets)return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:structuredClone(current)},409);
          current.namedPropertyGroupPresets=structuredClone(patch.namedPropertyGroupPresets);current.revisions.namedPropertyGroupPresets++;
          return json({ok:true,data:{...structuredClone(current),ownerUserId:user}});
        }
        if(namedPropertyGroupPresetsFixture&&Object.hasOwn(patch,'namedStylePresets')){
          if(patch.baseRevisions?.namedStylePresets!==current.revisions.namedStylePresets)return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:structuredClone(current)},409);
          current.namedStylePresets=structuredClone(patch.namedStylePresets);current.revisions.namedStylePresets++;
          return json({ok:true,data:{...structuredClone(current),ownerUserId:user}});
        }
        if(namedPropertyGroupPresetsFixture&&Object.hasOwn(patch,'namedResponsiveStylePresets')){
          if(patch.baseRevisions?.namedResponsiveStylePresets!==current.revisions.namedResponsiveStylePresets)return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:structuredClone(current)},409);
          current.namedResponsiveStylePresets=structuredClone(patch.namedResponsiveStylePresets);current.revisions.namedResponsiveStylePresets++;
          return json({ok:true,data:{...structuredClone(current),ownerUserId:user}});
        }
        if(Object.hasOwn(patch,'layerTreeByPage')){
          layerWrites.push(structuredClone(patch));
          if(holdFirstLayerWrite&&layerWrites.length===1)await firstLayerWriteGate;
          if(failLayerWrites)return json({ok:false,error:{code:'PREFERENCES_UNAVAILABLE'}},503);
          if(patch.baseRevisions?.layerTreeByPage!==current.revisions.layerTreeByPage)return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:structuredClone(current)},409);
          current.layerTreeByPage=structuredClone(patch.layerTreeByPage);current.revisions.layerTreeByPage++;
        }
        return json({ok:true,data:structuredClone(current)});
      }
    }
    if(url.pathname==='/api/admin/pages'){
      if(url.searchParams.get('archived')==='1')return json({ok:true,data:[]});
      return json({ok:true,data:[first,second].map(({page})=>({id:page.id,slug:page.slug,title:page.name,revision:1,isPublished:false,content:pageCatalogSnapshot})),verifiedRouteOrigins,verifiedRouteOriginsComplete:true});
    }
    if(url.pathname==='/api/admin/navigation'){
      const placement=url.searchParams.get('placement')==='footer'?'footer':'navigation';
      if(placement===navigationFailurePlacement)return json({ok:false,error:{code:'NAVIGATION_UNAVAILABLE'}},503);
      const target=creatorWorkspace?'https://creator.example.test/tina?manual=probe#usage-anchor':'https://creator.example.test/p/first-page?from=global-nav#usage-anchor';
      const publishedTarget=creatorWorkspace?'https://creator.example.test/tina?manual=probe#usage-anchor':'https://creator.example.test/p/first-page?from=published-nav#usage-anchor';
      const items=siteNavigationReferences?[{id:`${placement}-target`,type:'external',label:placement==='footer'?'Lábléc célhivatkozása':'Fejléc célhivatkozása',url:target,children:[]}]:[];
      const publishedItems=siteNavigationReferences?[{id:`${placement}-published-target`,type:'external',label:placement==='footer'?'Közzétett lábléc célhivatkozása':'Közzétett fejléc célhivatkozása',url:publishedTarget,children:[]}]:[];
      return json({ok:true,data:{draft:{schemaVersion:1,items},...(placement===navigationMissingPublishedPlacement?{}:{published:{schemaVersion:1,items:publishedItems}})}});
    }
    if(url.pathname==='/api/admin/editor'){
      const pageId=url.searchParams.get('pageId')||first.page.id;
      if(req.method==='GET'&&pageId===pageInventoryFailurePageId)return json({ok:false,error:{code:'EDITOR_PAGE_UNAVAILABLE'}},503);
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:{...draft,activePageId:pageId},publishedRevisionId:null},revisions:[{id:`revision-${pageId}`,version:1}]}});
      let body='';for await(const chunk of req)body+=chunk;const saved=JSON.parse(body);saveWrites.push(saved);return json({ok:true,data:{pageId,version:2,revisionId:'revision-saved',published:Boolean(saved.publish)}});
    }
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(publicRoot,'.'+url.pathname);
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  return {server,first,second,crossPageLink,crossPageSocial,draft,pageCatalogSnapshot,preferences,getPreferences,saveWrites,layerWrites,releaseFirstLayerWrite};
}

async function openPage(t,fixture,pageId,userId='user-a',pathname=null,{waitForWorkspacePreferenceWrite=false}={}){
  const context=await (await getBrowser()).newContext({viewport:{width:1366,height:900}});t.after(()=>context.close());
  const address=`http://127.0.0.1:${fixture.server.address().port}`;
  await context.addCookies([{name:'test_user',value:userId,url:address}]);
  const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const isPreferencesRoute=pathname=>pathname==='/api/admin/editor/preferences'||pathname==='/creator/tina/editor-preferences';
  const preferencesRead=page.waitForResponse(response=>isPreferencesRoute(new URL(response.url()).pathname)&&response.request().method()==='GET');
  await page.goto(`${address}${pathname||'/editor-v2/index.html'}?pageId=${encodeURIComponent(pageId)}`,{waitUntil:'load'});
  await page.locator('.page-canvas .node').first().waitFor();
  await preferencesRead;
  const workspaceWrite=waitForWorkspacePreferenceWrite?page.waitForResponse(response=>{
    if(!isPreferencesRoute(new URL(response.url()).pathname)||response.request().method()!=='PUT')return false;
    try{return Object.hasOwn(JSON.parse(response.request().postData()||'{}'),'workspace')}catch{return false}
  }):null;
  await page.locator('.rail-btn[data-tab="layers"]').click();
  if(workspaceWrite)await workspaceWrite;
  return {page,errors};
}

let browserPromise;
function getBrowser(){browserPromise??=chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});return browserPromise}
test.after(async()=>{if(browserPromise)await(await browserPromise).close()});

test('layer expansion persists per page and account, filters stale IDs and stays outside Save/Publish',async t=>{
  const fixture=startServer();
  const seeded=fixture.getPreferences('user-a');seeded.layerTreeByPage={page_first:['stale-node',fixture.first.leaf.id]};seeded.revisions.layerTreeByPage=2;
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const firstTab=await openPage(t,fixture,fixture.first.page.id);
  const row=firstTab.page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  await row.waitFor();
  assert.equal(await firstTab.page.locator(`.layer-row[data-node-id="${fixture.first.empty.id}"]`).getAttribute('aria-expanded'),null,'an empty container is not rendered as an expandable branch');
  assert.equal(await row.getAttribute('aria-expanded'),'true','stale IDs and leaf IDs are ignored, leaving valid containers expanded by default');
  await firstTab.page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"] .layer-caret`).click();
  assert.equal(await row.getAttribute('aria-expanded'),'false');
  await until(()=>fixture.getPreferences('user-a').layerTreeByPage.page_first?.includes(fixture.first.section.id),'collapsed state did not reach the per-user preference route');
  assert.equal(fixture.saveWrites.length,0,'tree navigation never triggers Page Model Save or Publish');

  const secondTab=await openPage(t,fixture,fixture.second.page.id);
  const secondRow=secondTab.page.locator(`.layer-row[data-node-id="${fixture.second.section.id}"]`);
  assert.equal(await secondRow.getAttribute('aria-expanded'),'true','each page starts from its own expansion preference');
  await secondTab.page.locator(`.layer-row[data-node-id="${fixture.second.section.id}"] .layer-caret`).click();
  await until(()=>fixture.getPreferences('user-a').layerTreeByPage.page_second?.includes(fixture.second.section.id),'second page state was not stored separately');
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage.page_first,[fixture.first.section.id]);
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage.page_second,[fixture.second.section.id]);

  const otherUser=await openPage(t,fixture,fixture.first.page.id,'user-b');
  const otherRow=otherUser.page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  assert.equal(await otherRow.getAttribute('aria-expanded'),'true','a different account cannot inherit the first user tree state');
  await otherUser.page.reload({waitUntil:'load'});await otherUser.page.locator('.rail-btn[data-tab="layers"]').click();
  assert.equal(await otherRow.getAttribute('aria-expanded'),'true','the per-account default survives reload without sharing another user’s state');

  await firstTab.page.reload({waitUntil:'load'});await firstTab.page.locator('.rail-btn[data-tab="layers"]').click();
  const restored=firstTab.page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  assert.equal(await restored.getAttribute('aria-expanded'),'false','the same account and page restore its collapsed branch after reload');
  assert.equal(await firstTab.page.locator('.layer-row').count(),3,'collapsed descendants stay out of the virtual accessibility tree');
  assert.deepEqual(fixture.saveWrites,[],'only the preference endpoint changes; Save and Publish are untouched');
  assert.deepEqual(firstTab.errors,[]);assert.deepEqual(secondTab.errors,[]);assert.deepEqual(otherUser.errors,[]);
});

test('layer reference inventory opens a verified custom-domain route anchor without saving or publishing',async t=>{
  const fixture=startServer({crossPageReference:true,verifiedRouteOrigins:['https://creator.example.test']});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  fixture.draft.pages[fixture.second.page.id].nodes[fixture.crossPageLink.id].props.href='https://creator.example.test/p/first-page?from=creator#usage-anchor';
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.waitForFunction(()=>/1 oldalútvonal/.test(document.querySelector('#layerReferenceStatus')?.textContent||''));
  assert.match(await editor.page.locator('#layerReferenceStatus').textContent(),/1 oldalútvonal/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/Második oldal/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/https:\/\/creator\.example\.test\/p\/first-page#usage-anchor/);
  assert.doesNotMatch(await editor.page.locator('#layerReferenceList').textContent(),/from=creator/,'the Inspector never displays opaque route query values');
  const referenceButton=editor.page.locator(`#layerReferenceList [data-reference-source-id="${fixture.crossPageLink.id}"]`);
  assert.equal(await referenceButton.getAttribute('data-reference-source-page-id'),fixture.second.page.id);
  await referenceButton.click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'hidden'});
  await editor.page.waitForFunction(()=>document.querySelector('.page-row.active strong')?.textContent==='Második oldal');
  await editor.page.waitForFunction(sourceId=>document.querySelector(`.layer-row[data-node-id="${sourceId}"]`),fixture.crossPageLink.id);
  assert.match(await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.crossPageLink.id}"]`).getAttribute('class'),/\bactive\b/,'the source layer is selected after navigation');
  assert.equal(await editor.page.locator('.page-row.active strong').textContent(),'Második oldal','the source layer opens on its own page');
  assert.equal(fixture.saveWrites.length,0,'reference navigation does not save the source draft');
  assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory refreshes tenant pages and catches links missing from a stale cached catalog',async t=>{
  const fixture=startServer({crossPageReference:true,stalePageCatalog:true,verifiedRouteOrigins:['https://creator.example.test']});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  assert.equal(fixture.pageCatalogSnapshot.pages[fixture.second.page.id].nodes[fixture.crossPageLink.id],undefined);
  assert.ok(fixture.draft.pages[fixture.second.page.id].nodes[fixture.crossPageLink.id]);
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.waitForFunction(()=>/1 oldalútvonal/.test(document.querySelector('#layerReferenceStatus')?.textContent||''));
  assert.match(await editor.page.locator('#layerReferenceStatus').textContent(),/1 oldalútvonal/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/Második oldal/);
  const referenceButton=editor.page.locator(`#layerReferenceList [data-reference-source-id="${fixture.crossPageLink.id}"]`);
  await referenceButton.click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'hidden'});
  await editor.page.waitForFunction(()=>document.querySelector('.page-row.active strong')?.textContent==='Második oldal');
  assert.match(await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.crossPageLink.id}"]`).getAttribute('class'),/\bactive\b/);
  assert.equal(fixture.saveWrites.length,0,'fresh inventory and navigation never save or publish');
  assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory fails closed when any tenant page snapshot cannot be refreshed',async t=>{
  const fixture=startServer({crossPageReference:true,pageInventoryFailurePageId:'page_second'});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.getByText('A tenant teljes, friss oldal- és navigációs hivatkozáslistája nem tölthető be; részleges eredmény nem jeleníthető meg.').waitFor();
  assert.match(await editor.page.locator('#layerReferenceStatus').textContent(),/Egy saját oldal dokumentuma nem ellenőrizhető/);assert.doesNotMatch(await editor.page.locator('#layerReferenceStatus').textContent(),/EDITOR_PAGE_UNAVAILABLE|page_second/,'fixed safe reason never exposes mock API details');
  assert.equal(await editor.page.locator('#layerReferenceList [data-reference-source-id]').count(),0,'partial references are never shown');
  assert.equal(fixture.saveWrites.length,0,'failed inventory is read-only');
  assert.deepEqual(editor.errors,[]);
  assert.equal(await editor.page.locator('#layerReferenceFilters').isHidden(),true);
});

test('layer reference inventory opens a social website route anchor without saving or publishing',async t=>{
  const fixture=startServer({crossPageSocialReference:true,verifiedRouteOrigins:['https://creator.example.test']});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  fixture.draft.pages[fixture.second.page.id].nodes[fixture.crossPageSocial.id].props.socialLinks.items[0].href='https://creator.example.test/p/first-page?from=social#usage-anchor';
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.waitForFunction(()=>/1 oldalútvonal/.test(document.querySelector('#layerReferenceStatus')?.textContent||''));
  assert.match(await editor.page.locator('#layerReferenceStatus').textContent(),/1 oldalútvonal/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/Weboldal közösségi hivatkozása/);
  assert.doesNotMatch(await editor.page.locator('#layerReferenceList').textContent(),/from=social/,'social route query values stay hidden');
  const referenceButton=editor.page.locator(`#layerReferenceList [data-reference-source-id="${fixture.crossPageSocial.id}"]`);
  assert.equal(await referenceButton.getAttribute('data-reference-source-page-id'),fixture.second.page.id);
  await referenceButton.click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'hidden'});
  await editor.page.waitForFunction(()=>document.querySelector('.page-row.active strong')?.textContent==='Második oldal');
  assert.match(await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.crossPageSocial.id}"]`).getAttribute('class'),/\bactive\b/,'the social-link source layer is selected after navigation');
  assert.equal(fixture.saveWrites.length,0,'social reference navigation does not save or publish');
  assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory includes draft and published header/footer links without exposing route queries',async t=>{
  const fixture=startServer({crossPageReference:true,siteNavigationReferences:true,verifiedRouteOrigins:['https://creator.example.test'],workspacePreferenceDelayMs:350});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id,'user-a',null,{waitForWorkspacePreferenceWrite:true});
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.waitForFunction(()=>/4 további útvonal/.test(document.querySelector('#layerReferenceStatus')?.textContent||''));
  const inventory=await editor.page.locator('#layerReferenceList').textContent();
  assert.match(inventory,/Fejléc célhivatkozása · Fejléc piszkozat-navigáció/);assert.match(inventory,/Lábléc célhivatkozása · Lábléc piszkozat-navigáció/);
  assert.match(inventory,/Közzétett fejléc célhivatkozása · Fejléc közzétett-navigáció/);assert.match(inventory,/Közzétett lábléc célhivatkozása · Lábléc közzétett-navigáció/);
  assert.match(inventory,/https:\/\/creator\.example\.test\/p\/first-page#usage-anchor/);
  assert.doesNotMatch(inventory,/from=(global|published)-nav/,'navigation query values are redacted');
  assert.equal(await editor.page.locator('#layerReferenceList [data-reference-source-id^="navigation:"]').count(),0,'site navigation references do not pretend to have an Editor layer');
  const tab=editor.page,filters=tab.locator('#layerReferenceFilters'),search=tab.locator('#layerReferenceSearch'),kind=tab.locator('#layerReferenceKind'),count=tab.locator('#layerReferenceFilterCount'),rows=tab.locator('#layerReferenceList li[data-reference-kind]');await filters.waitFor({state:'visible'});const full=await rows.count();assert.ok(full>=5);assert.equal(await count.textContent(),full+' / '+full+' hivatkozás');
  const requests=[];const track=req=>{if(new URL(req.url()).pathname.startsWith('/api/admin/'))requests.push({method:req.method(),path:new URL(req.url()).pathname,body:req.postData()})};tab.on('request',track);await kind.selectOption('site-navigation');assert.equal(await rows.filter({visible:true}).count(),4);await search.fill('kozzetett fejlec');assert.equal(await rows.filter({visible:true}).count(),1);assert.match(await rows.filter({visible:true}).textContent(),/Közzétett fejléc célhivatkozása/);assert.match(await count.textContent(),/^1 \/ /);await search.fill('from=global-nav');assert.equal(await rows.filter({visible:true}).count(),0);assert.match(await count.textContent(),/Nincs találat/);assert.equal(await rows.count(),0);assert.match(await count.textContent(),new RegExp('^0 / '+full));await tab.locator('#clearLayerReferenceFilters').click();assert.equal(await tab.evaluate(()=>document.activeElement?.id),'layerReferenceSearch');assert.equal(await rows.filter({visible:true}).count(),full);assert.deepEqual(requests,[],'local filtering cannot perform network requests after the setup workspace preference response settles');tab.off('request',track);
  await tab.setViewportSize({width:320,height:680});const geometry=await filters.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,heights:[...el.querySelectorAll('input,select,button')].map(e=>e.getBoundingClientRect().height)}));assert.ok(geometry.scroll<=geometry.width+2,JSON.stringify(geometry));assert.ok(geometry.heights.every(h=>h>=43.5),JSON.stringify(geometry));await tab.locator('#closeLayerReferenceDialog').click();await tab.waitForFunction(()=>document.querySelector('#layerReferenceList').children.length===0);assert.equal(await filters.isHidden(),true);assert.equal(await search.inputValue(),'');assert.equal(await kind.inputValue(),'all');
  assert.deepEqual(fixture.saveWrites,[],'fresh menu reads never save or publish a page');assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory bounds large results to forty visible rows and searches all verified references',async t=>{
 const fixture=startServer({crossPageReference:true,manyCrossPageReferences:85,deep:0});await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));const {page,errors}=await openPage(t,fixture,fixture.first.page.id);await page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();await page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();const list=page.locator('#layerReferenceList'),rows=list.locator('li[data-reference-kind]'),count=page.locator('#layerReferenceFilterCount'),pager=page.locator('#layerReferencePager'),info=page.locator('#layerReferencePageInfo'),search=page.locator('#layerReferenceSearch');await count.filter({hasText:'86 / 86 hivatkozás'}).waitFor();await pager.waitFor({state:'visible'});assert.equal(await rows.count(),40);assert.equal(await info.textContent(),'1 / 3. oldal');assert.equal(await page.locator('#layerReferencePrevious').isDisabled(),true);assert.doesNotMatch(await list.textContent(),/secret=hidden|085/);
 // Drain setup-time account preference writes before measuring the local-only filter controls.
 // The Editor debounces preference persistence by 250 ms, so the first quiet window alone can
 // finish before that timer fires on slower hosted runners.
 await page.waitForLoadState('networkidle');await page.waitForTimeout(300);await page.waitForLoadState('networkidle');
 const requests=[];const track=req=>{if(new URL(req.url()).pathname.startsWith('/api/admin/'))requests.push(req.method())};page.on('request',track);await page.locator('#layerReferenceNext').click();assert.equal(await rows.count(),40);assert.equal(await info.textContent(),'2 / 3. oldal');await page.locator('#layerReferenceNext').click();assert.equal(await rows.count(),6);assert.equal(await info.textContent(),'3 / 3. oldal');assert.equal(await page.locator('#layerReferenceNext').isDisabled(),true);assert.equal(await page.evaluate(()=>document.activeElement?.id),'layerReferencePrevious');assert.match(await list.textContent(),/Tömeges útvonal 085/);assert.doesNotMatch(await list.textContent(),/secret=hidden/);
 await search.fill('tomeges utvonal 001');assert.equal(await rows.count(),1);assert.equal(await pager.isHidden(),true);assert.match(await list.textContent(),/Tömeges útvonal 001/);await search.fill('tomeges utvonal 085');assert.equal(await rows.count(),1);assert.match(await list.textContent(),/Tömeges útvonal 085/);await search.fill('secret=hidden');assert.equal(await rows.count(),0);assert.match(await count.textContent(),/0 \/ 86/);await page.locator('#clearLayerReferenceFilters').click();assert.equal(await rows.count(),40);assert.equal(await info.textContent(),'1 / 3. oldal');assert.deepEqual(requests,[]);page.off('request',track);await page.setViewportSize({width:320,height:680});const bounds=await pager.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,heights:[...el.querySelectorAll('button')].map(e=>e.getBoundingClientRect().height)}));assert.ok(bounds.scroll<=bounds.width+2,JSON.stringify(bounds));assert.ok(bounds.heights.every(h=>h>=43.5),JSON.stringify(bounds));const compact=await page.evaluate(()=>({dialog:document.querySelector('#layerReferenceDialog').getBoundingClientRect().bottom,pager:document.querySelector('#layerReferencePager').getBoundingClientRect().bottom,first:document.querySelector('#layerReferenceList li').getBoundingClientRect().top}));assert.ok(compact.pager<=compact.dialog+1&&compact.first<compact.dialog,JSON.stringify(compact));await page.locator('#closeLayerReferenceDialog').click();await page.waitForFunction(()=>document.querySelector('#layerReferenceList').children.length===0);assert.equal(await pager.isHidden(),true);assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(errors,[]);
});

test('layer reference inventory recognizes the Creator tenant public homepage route and redacts its query',async t=>{
  const fixture=startServer({crossPageReference:true,siteNavigationReferences:true,creatorWorkspace:true,verifiedRouteOrigins:['https://creator.example.test']});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id,'user-a','/creator/tina/editor');
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.waitForFunction(()=>/4 további útvonal/.test(document.querySelector('#layerReferenceStatus')?.textContent||''));
  const status=await editor.page.locator('#layerReferenceStatus').textContent(),inventory=await editor.page.locator('#layerReferenceList').textContent();
  assert.match(status,/4 további útvonal/);
  assert.match(inventory,/https:\/\/creator\.example\.test\/tina#usage-anchor/);
  assert.doesNotMatch(inventory,/manual=probe/,'Creator route query stays redacted in the list');
  assert.equal(await editor.page.locator('#layerReferenceList [data-reference-source-id^="navigation:"]').count(),0);
  assert.deepEqual(fixture.saveWrites,[],'Creator route inventory is read-only');assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory fails closed when header or footer navigation cannot be loaded',async t=>{
  const fixture=startServer({crossPageReference:true,navigationFailurePlacement:'footer'});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.getByText('A tenant teljes, friss oldal- és navigációs hivatkozáslistája nem tölthető be; részleges eredmény nem jeleníthető meg.').waitFor();
  assert.equal(await editor.page.locator('#layerReferenceList li').count(),0,'a failed footer read suppresses otherwise available page references');
  assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory fails closed when a published navigation snapshot is missing',async t=>{
  const fixture=startServer({crossPageReference:true,siteNavigationReferences:true,navigationMissingPublishedPlacement:'footer'});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.getByText('A tenant teljes, friss oldal- és navigációs hivatkozáslistája nem tölthető be; részleges eredmény nem jeleníthető meg.').waitFor();
  assert.equal(await editor.page.locator('#layerReferenceList li').count(),0,'missing published state cannot leave a draft-only partial inventory');
  assert.deepEqual(fixture.saveWrites,[],'fail-closed reads do not save or publish');assert.deepEqual(editor.errors,[]);
});

test('layer reference inventory explains a missing public anchor and gives exact Inspector field guidance',async t=>{
  const fixture=startServer({crossPageReference:true,omitFirstAnchor:true,siteNavigationReferences:true,verifiedRouteOrigins:['https://creator.example.test']});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const editor=await openPage(t,fixture,fixture.first.page.id);
  await editor.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
  await editor.page.getByRole('button',{name:'Hivatkozások megtekintése'}).click();
  await editor.page.locator('#layerReferenceDialog').waitFor({state:'visible'});
  await editor.page.getByText('A réteghez előbb horgonyazonosító kell',{exact:true}).waitFor();
  assert.match(await editor.page.locator('#layerReferenceStatus').textContent(),/nincs publikus horgonyazonosító/);
  assert.doesNotMatch(await editor.page.locator('#layerReferenceList').textContent(),/from=global-nav|from=published-nav/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/Haladó fül „Oldalbeli hivatkozási azonosító” mezőjében/);
  assert.match(await editor.page.locator('#layerReferenceList').textContent(),/URL #fragmentuma pontosan ezzel az ID-val egyezzen/);
  assert.deepEqual(fixture.saveWrites,[],'guidance never saves or publishes');assert.deepEqual(editor.errors,[]);
});

test('failed account preference writes keep collapse local without changing page content',async t=>{
  const fixture=startServer({failLayerWrites:true});await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const row=page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  await page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"] .layer-caret`).click();
  assert.equal(await row.getAttribute('aria-expanded'),'false','a failed optional preference write does not undo the current local interaction');
  await page.waitForFunction(()=>document.querySelector('#elementPaletteStatus')?.textContent?.includes('helyben megmaradt'));
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage,{},'failed writes never mutate server preferences');
  assert.deepEqual(fixture.saveWrites,[],'the failed preference write does not create or publish a Page Model revision');
  assert.deepEqual(errors,[]);
});

test('a session owner change while syncing the layer tree clears the prior account view and fences the editor',async t=>{
  const fixture=startServer();await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id,'user-a');
  const row=page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  await row.click();
  assert.equal(await page.locator('#recentLayerSelection [data-recent-layer-id="'+fixture.first.section.id+'"]').count(),1,'the private prior account has a recent node');
  await page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"] .layer-caret`).click();
  assert.equal(await row.getAttribute('aria-expanded'),'false');
  await page.setViewportSize({width:390,height:844});
  await page.context().addCookies([{name:'test_user',value:'user-b',url:`http://127.0.0.1:${fixture.server.address().port}`}]);
  await page.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));
  assert.equal(await page.locator('#recentLayerSelectionHost').count(),0,'account mismatch clears private recent node navigation');
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage,{},'owner mismatch must not persist the old account state');
  assert.deepEqual(fixture.getPreferences('user-b').layerTreeByPage,{},'owner mismatch must not write into the new account');
  assert.equal(await page.locator('#save').isDisabled(),true,'an owner mismatch fences Save until the Editor reloads under the new account');
  assert.equal(await page.locator('.workspace').getAttribute('aria-hidden'),'true','an account mismatch removes the previous tenant workspace from the accessibility tree');
  assert.equal(await page.locator('.workspace').evaluate(el=>getComputedStyle(el).visibility),'hidden','the old tenant page is not visible behind the account-change prompt');
  assert.equal(await page.locator('#exportConflictDraft').isHidden(),true,'an account mismatch never offers a private old-account export');
  assert.match(await page.locator('#revisionConflictTitle').textContent(),/fiók megváltozott/i,'the blocking message describes account identity loss instead of a recoverable draft conflict');
  assert.equal(await page.locator('#revisionConflict').getAttribute('role'),'alertdialog');
  assert.equal(await page.locator('#revisionConflict').getAttribute('aria-modal'),'true');
  assert.match(await page.locator('#reloadConflictPage').textContent(),/saját munkaterület újratöltése/i);
  assert.equal(await page.locator('#reloadConflictPage').isEnabled(),true,'the account-change panel only offers a route back through the authenticated page load');
  assert.deepEqual(fixture.saveWrites,[],'account preference fencing never saves or publishes the page');
  assert.deepEqual(errors,[]);
});

test('layer-tree account persistence enforces its bounded collapsed-node preference budget',async t=>{
  const fixture=startServer({deep:2,secondDeep:100});
  const secondChain=[fixture.second.section];
  while(secondChain.length<=fixture.second.deep){const current=secondChain.at(-1),child=current.children.map(id=>fixture.second.page.nodes[id]).find(node=>node?.type===NODE_TYPES.CONTAINER);assert.ok(child);secondChain.push(child)}
  const preferences=fixture.getPreferences('user-a');preferences.layerTreeByPage.page_second=secondChain.slice(-95).map(node=>node.id);preferences.revisions.layerTreeByPage=1;
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const chain=[fixture.first.section];
  while(chain.length<=fixture.first.deep){const current=chain.at(-1),child=current.children.map(id=>fixture.first.page.nodes[id]).find(node=>node?.type===NODE_TYPES.CONTAINER);assert.ok(child);chain.push(child)}
  const parent=chain[1],next=chain[0];
  await page.locator(`.layer-row[data-node-id="${parent.id}"] .layer-caret`).click();
  await page.locator(`.layer-row[data-node-id="${next.id}"] .layer-caret`).click();
  assert.equal(await page.locator(`.layer-row[data-node-id="${next.id}"]`).getAttribute('aria-expanded'),'true','the 97th pointer collapse is rejected');
  await page.locator(`.layer-row[data-node-id="${next.id}"]`).focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator(`.layer-row[data-node-id="${next.id}"]`).getAttribute('aria-expanded'),'true','the 97th keyboard collapse stays expanded instead of creating a preference payload rejected by the server');
  await page.waitForFunction(()=>document.querySelector('#layerTreeViewStatus')?.textContent?.includes('Legfeljebb 96'));
  await delay(350);
  assert.match(await page.locator('#layerTreeViewStatus').textContent(),/Legfeljebb 96/,'a completed preference sync must not overwrite the limit explanation beside the layer controls');
  await page.getByRole('button',{name:'Fő ágak összecsukása'}).click();
  assert.equal(await page.locator(`.layer-row[data-node-id="${next.id}"]`).getAttribute('aria-expanded'),'true','bulk collapse must reject an over-budget change atomically');
  assert.match(await page.locator('#layerTreeViewStatus').textContent(),/Legfeljebb 96/);
  await until(()=>Object.values(fixture.getPreferences('user-a').layerTreeByPage).reduce((total,ids)=>total+ids.length,0)===96,'the bounded account preference should store all allowed collapsed nodes');
  assert.deepEqual(fixture.saveWrites,[],'the preference limit never routes through Page Model save or publish');
  assert.deepEqual(errors,[]);
});

test('keyboard expand and collapse share the bounded account preference path',async t=>{
  const fixture=startServer({deep:2});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const row=page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`);
  await row.click();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await row.getAttribute('aria-expanded'),'false');
  await until(()=>fixture.getPreferences('user-a').layerTreeByPage.page_first?.includes(fixture.first.section.id),'keyboard collapse should persist just like a pointer collapse');
  await page.reload({waitUntil:'load'});await page.locator('.rail-btn[data-tab="layers"]').click();
  assert.equal(await row.getAttribute('aria-expanded'),'false');
  await row.focus();await page.keyboard.press('ArrowRight');
  assert.equal(await row.getAttribute('aria-expanded'),'true');
  await until(()=>!fixture.getPreferences('user-a').layerTreeByPage.page_first?.includes(fixture.first.section.id),'keyboard expansion should persist');
  assert.equal(await row.evaluate(node=>document.activeElement===node),true,'keyboard focus survives the tree rerender');
  assert.equal(fixture.saveWrites.length,0,'keyboard tree navigation must not save or publish');
  assert.deepEqual(errors,[]);
});

test('layer search finds unaccented names and types through collapsed ancestors without changing preferences or selection',async t=>{
  const fixture=startServer({deep:2});
  const prefs=fixture.getPreferences('user-a');prefs.layerTreeByPage.page_first=[fixture.first.section.id];prefs.revisions.layerTreeByPage=1;
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const section=page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`),leaf=page.locator(`.layer-row[data-node-id="${fixture.first.leaf.id}"]`),search=page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
  const before=structuredClone(fixture.getPreferences('user-a'));
  assert.equal(await section.getAttribute('aria-expanded'),'false');assert.equal(await leaf.isVisible(),false);
  await search.fill('elso oldal szoveg');
  assert.equal(await page.locator('#layerSearchStatus').textContent(),'1 találat — a szülőrétegekkel együtt.');
  assert.deepEqual(await page.locator('#layersTree .layer-row').evaluateAll(rows=>rows.map(row=>row.dataset.nodeId)),[fixture.first.page.rootId,fixture.first.section.id,fixture.first.leaf.id],'only the matching node and its ancestors are displayed');
  assert.equal(await section.getAttribute('aria-expanded'),'true');assert.equal(await leaf.isVisible(),true);
  assert.equal(await leaf.getAttribute('aria-selected'),'false','search does not implicitly change the Page Model selection');
  await search.fill('text');assert.equal(await leaf.isVisible(),true,'canonical node type is searchable');
  await search.fill('tartalom');assert.equal(await leaf.isVisible(),true,'authored element text is searchable even when it is not part of the layer name');
  await leaf.click();assert.equal(await leaf.getAttribute('aria-selected'),'true','a found layer remains directly selectable');
  await search.fill('TARTALOM');assert.equal(await leaf.getAttribute('aria-selected'),'true','search is accent/case insensitive and preserves the existing selection');
  await search.fill('nincs ilyen reteg');
  assert.equal(await page.locator('#layersTree .layer-row').count(),0);assert.equal(await page.locator('#layerSearchStatus').textContent(),'Nincs egyező réteg.');
  await search.press('Escape');
  assert.equal(await search.inputValue(),'');assert.equal(await section.getAttribute('aria-expanded'),'false','clearing search restores the saved collapse state');assert.equal(await leaf.isVisible(),false);
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage,before.layerTreeByPage,'search expansion does not write preferences');
  assert.equal(fixture.getPreferences('user-a').revisions.layerTreeByPage,before.revisions.layerTreeByPage);
  assert.deepEqual(fixture.saveWrites,[],'search and selection do not save or publish');assert.deepEqual(errors,[]);
});

test('content search behaves independently for two Creator tenants with colliding layer IDs',async t=>{
 const fixtures=[
  startServer({deep:1,firstLeafId:'same-logical-layer-id',firstLeafText:'Alfa alkotó lila'}),
  startServer({deep:1,firstLeafId:'same-logical-layer-id',firstLeafText:'Bravo csatorna arany'})
 ];
 await Promise.all(fixtures.map(fixture=>new Promise(done=>fixture.server.listen(0,'127.0.0.1',done))));
 t.after(()=>Promise.all(fixtures.map(fixture=>new Promise(done=>fixture.server.close(done)))));
 const first=await openPage(t,fixtures[0],fixtures[0].first.page.id,'user-a');
 const second=await openPage(t,fixtures[1],fixtures[1].first.page.id,'user-b');
 for(const [index,result] of [[0,first],[1,second]]){
  const own=index===0?'alfa alkoto lila':'bravo csatorna arany';
  const other=index===0?'bravo csatorna arany':'alfa alkoto lila';
  const search=result.page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
  await search.fill(own);assert.equal(await result.page.locator('.layer-row[data-node-id="same-logical-layer-id"]').count(),1);
  await search.fill(other);assert.equal(await result.page.locator('#layersTree .layer-row').count(),0,'a colliding node ID does not make another tenant\'s distinct authored text searchable');
  assert.deepEqual(result.errors,[]);
 }
 assert.deepEqual(fixtures.flatMap(fixture=>fixture.saveWrites),[],'cross-tenant UI filtering never saves or publishes');
});

test('hidden selection keeps one visible tree tab stop and can be revealed without model changes',async t=>{
  const fixture=startServer({deep:2});
  const preferences=fixture.getPreferences('user-a');
  const sectionId=fixture.first.section.id,leafId=fixture.first.leaf.id,otherId=fixture.second.section.id;
  preferences.layerTreeByPage={page_first:[sectionId],page_second:[otherId]};preferences.revisions.layerTreeByPage=1;
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const row=id=>page.locator(`.layer-row[data-node-id="${id}"]`),section=row(sectionId),leaf=row(leafId);
  const search=page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
  const tabStops=()=>page.locator('#layersTree .layer-row[tabindex="0"]').evaluateAll(rows=>rows.map(row=>({id:row.dataset.nodeId,hidden:!!row.closest('.layer-children[hidden]')})));
  const reveal=page.getByRole('button',{name:'Kijelölt megkeresése'}),expand=page.getByRole('button',{name:'Mind kinyit'}),collapse=page.getByRole('button',{name:'Fő ágak összecsukása'});
  await search.fill('elso oldal szoveg');await leaf.click();await search.press('Escape');
  assert.equal(await leaf.count(),0,'a filtered or collapsed selection is retained in editor state without mounting an inaccessible row');
  assert.deepEqual(await tabStops(),[{id:sectionId,hidden:false}]);
  assert.match(await page.locator('#layerTreeViewStatus').textContent(),/rejtve/);
  await search.fill('nincs ilyen reteg');
  assert.deepEqual(await tabStops(),[]);assert.equal(await expand.isDisabled(),true);assert.equal(await collapse.isDisabled(),true);
  await reveal.click();
  assert.equal(await search.inputValue(),'');assert.equal(await leaf.isVisible(),true);assert.equal(await leaf.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(await tabStops(),[{id:leafId,hidden:false}]);
  await until(()=>!preferences.layerTreeByPage.page_first?.includes(sectionId),'reveal should persist the necessary expansion');
  await collapse.click();
  assert.equal(await leaf.count(),0);assert.equal(await section.getAttribute('aria-expanded'),'false');
  assert.deepEqual(await tabStops(),[{id:sectionId,hidden:false}]);assert.equal(await section.evaluate(el=>el===document.activeElement),true);
  await until(()=>preferences.layerTreeByPage.page_first?.includes(sectionId),'bulk collapse should persist');
  await expand.click();assert.equal(await leaf.isVisible(),true);assert.equal(await leaf.evaluate(el=>el===document.activeElement),true);
  await until(()=>preferences.layerTreeByPage.page_first?.length===0,'bulk expand should persist');
  assert.deepEqual(preferences.layerTreeByPage.page_second,[otherId]);
  assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(errors,[]);
});

test('layer isolation is volatile, saves no page state and stays separate across Creator sessions',async t=>{
 const fixture=startServer({deep:1});
 await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
 const first=await openPage(t,fixture,fixture.first.page.id,'user-a'),second=await openPage(t,fixture,fixture.first.page.id,'user-b');
 const row=id=>first.page.locator(`.layer-row[data-node-id="${id}"]`),leaf=row(fixture.first.leaf.id),empty=row(fixture.first.empty.id);
 assert.equal(await second.page.locator(`.layer-row[data-node-id="${fixture.first.empty.id}"]`).count(),1,'the second Creator starts with its full, independent tree view');
 await empty.click();await leaf.click();
 const history=first.page.locator('#recentLayerSelection');
 await history.locator('summary').click();
 assert.equal(await history.locator('[data-recent-layer-id="'+fixture.first.empty.id+'"]').isEnabled(),true);
 assert.equal(await second.page.locator('#recentLayerSelection [data-recent-layer-id]').count(),0,'colliding IDs do not share session recents');
 await first.page.locator('#layerTreeIsolationControls > summary').click();await first.page.getByRole('button',{name:'Kijelöltek elkülönítése'}).click();
 assert.deepEqual(await first.page.locator('#layersTree .layer-row').evaluateAll(rows=>rows.map(item=>item.dataset.nodeId)),[fixture.first.page.rootId,fixture.first.section.id,fixture.first.leaf.id]);
 assert.equal(await history.locator('[data-recent-layer-id="'+fixture.first.empty.id+'"]').isDisabled(),true,'recent shortcuts cannot escape isolation');
 assert.equal(await leaf.getAttribute('aria-selected'),'true');assert.equal(await empty.count(),0,'siblings outside the selected layer are temporarily hidden');
 assert.match(await first.page.locator('#layerTreeViewStatus').textContent(),/ideiglenes és nem mentődik/);
 const search=first.page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
 await search.fill('üres');assert.equal(await first.page.locator('#layerSearchStatus').textContent(),'Nincs egyező réteg.','search results outside the isolate are not announced as visible results');
 await search.press('Escape');assert.equal(await first.page.locator('#layersTree .layer-row').count(),3,'clearing search preserves the temporary isolate');
 assert.equal(await second.page.locator(`.layer-row[data-node-id="${fixture.first.empty.id}"]`).count(),1,'another tenant session does not inherit the temporary view');
 assert.deepEqual(fixture.layerWrites,[]);assert.deepEqual(fixture.saveWrites,[],'isolation makes no account preference, Save, or Publish request');
 await first.page.getByRole('button',{name:'Teljes rétegfa visszaállítása'}).click();
 assert.equal(await history.locator('[data-recent-layer-id="'+fixture.first.empty.id+'"]').isEnabled(),true,'restoring isolation re-enables the recent shortcut');
 assert.equal(await first.page.locator('#layersTree .layer-row').count(),5);assert.equal(await first.page.getByRole('button',{name:'Teljes rétegfa visszaállítása'}).isDisabled(),true);
 await first.page.getByRole('button',{name:'Kijelöltek elkülönítése'}).click();
 await first.page.reload();await first.page.locator('.rail-btn[data-tab="layers"]').click();
 assert.equal(await first.page.locator('#recentLayerSelection [data-recent-layer-id]').count(),0,'reload clears the volatile recent list');
 assert.equal(await first.page.locator(`.layer-row[data-node-id="${fixture.first.empty.id}"]`).count(),1,'reload resets view-only isolation and leaves the Page Model intact');
 assert.deepEqual(fixture.layerWrites,[]);assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(first.errors,[]);assert.deepEqual(second.errors,[]);
});

test('Alt left and right move a selected layer across parents and keep visible focus',async t=>{
  const fixture=startServer({deep:2});
  fixture.getPreferences('user-a').layerTreeByPage.page_first=[fixture.first.section.id];
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const id=fixture.first.empty.id,section=page.locator(`.layer-row[data-node-id="${fixture.first.section.id}"]`),row=page.locator(`.layer-row[data-node-id="${id}"]`);
  const parent=()=>row.evaluate(node=>node.closest('.layer-entry').dataset.parentId);
  await row.click();await page.keyboard.press('Alt+ArrowRight');
  assert.equal(await row.count(),0,'reparenting under a collapsed container keeps the selected layer unmounted');
  assert.equal(await section.evaluate(el=>el===document.activeElement),true);
  await page.getByRole('button',{name:'Kijelölt megkeresése'}).click();
  assert.equal(await parent(),fixture.first.section.id);assert.equal(await row.evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Alt+ArrowLeft');assert.equal(await parent(),fixture.first.page.rootId);
  assert.equal(await row.getAttribute('aria-selected'),'true');
  await page.locator('#undo').click();assert.equal(await parent(),fixture.first.section.id);
  await page.locator('#redo').click();assert.equal(await parent(),fixture.first.page.rootId);
  assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(errors,[]);
});
test('rapid collapse changes queued behind a slow preference PUT use the latest revision',async t=>{
  const fixture=startServer({deep:2,holdFirstLayerWrite:true});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));
  t.after(()=>{fixture.releaseFirstLayerWrite();return new Promise(done=>fixture.server.close(done))});
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const section=fixture.first.section,inner=section.children.map(id=>fixture.first.page.nodes[id]).find(node=>node.type===NODE_TYPES.CONTAINER);
  const caret=id=>page.locator(`.layer-row[data-node-id="${id}"] .layer-caret`);
  await caret(inner.id).click();
  await until(()=>fixture.layerWrites.length===1,'first preference PUT did not start');
  await caret(section.id).click();await delay(400);
  assert.equal(fixture.layerWrites.length,1,'second write waits behind the first request');
  fixture.releaseFirstLayerWrite();
  const preferences=fixture.getPreferences('user-a');
  await until(()=>preferences.revisions.layerTreeByPage===2,'second write must use the acknowledged first revision');
  assert.deepEqual(fixture.layerWrites.map(write=>write.baseRevisions.layerTreeByPage),[0,1]);
  assert.deepEqual(new Set(preferences.layerTreeByPage.page_first),new Set([inner.id,section.id]));
  assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(errors,[]);
});

test('a queued old-account layer preference write is discarded after an account switch',async t=>{
  const fixture=startServer({deep:2,holdFirstLayerWrite:true});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));
  t.after(()=>{fixture.releaseFirstLayerWrite();return new Promise(done=>fixture.server.close(done))});
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id,'user-a');
  const section=fixture.first.section,inner=section.children.map(id=>fixture.first.page.nodes[id]).find(node=>node.type===NODE_TYPES.CONTAINER);
  const caret=id=>page.locator(`.layer-row[data-node-id="${id}"] .layer-caret`);

  await caret(inner.id).click();
  await until(()=>fixture.layerWrites.length===1,'the first account preference PUT did not start');
  await caret(section.id).click();
  await delay(350);
  assert.equal(fixture.layerWrites.length,1,'the second old-account preference write is queued behind the pending request');

  await page.context().addCookies([{name:'test_user',value:'user-b',url:`http://127.0.0.1:${fixture.server.address().port}`}]);
  fixture.releaseFirstLayerWrite();
  await page.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));
  await delay(350);

  assert.equal(fixture.layerWrites.length,1,'account change discards the queued old-account write');
  assert.deepEqual(fixture.getPreferences('user-a').layerTreeByPage.page_first,[inner.id],'only the already-started write remains in its original account');
  assert.deepEqual(fixture.getPreferences('user-b').layerTreeByPage,{},'no queued old-account preference reaches the new account');
  assert.equal(await page.locator('#save').isDisabled(),true,'Save stays fenced after the account change');
  assert.deepEqual(fixture.saveWrites,[],'preference sync never saves or publishes the page');
  assert.deepEqual(errors,[]);
});

test('bulk layer selection, per-device visibility, locking and undo use atomic page commands',async t=>{
  const fixture=startServer({deep:2});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const section=fixture.first.section,leaf=fixture.first.leaf,other=section.children.map(id=>fixture.first.page.nodes[id]).find(node=>node.type===NODE_TYPES.CONTAINER);
  const row=id=>page.locator(`.layer-row[data-node-id="${id}"]`),toggle=(id,kind)=>page.locator(`.layer-${kind}-toggle[data-node-id="${id}"]`);
  const select=kind=>page.locator(`#layerWorkControls [data-layer-select="${kind}"]`),bulk=kind=>page.locator(`#layerWorkControls [data-layer-bulk="${kind}"]`);
  if(!(await row(leaf.id).count()))await page.getByRole('button',{name:'Mind kinyit'}).click();
  await page.locator('#layerWorkControls > summary').click();await row(section.id).locator('strong').click();await select('children').click();
  assert.equal(await row(leaf.id).getAttribute('aria-selected'),'true');assert.equal(await row(other.id).getAttribute('aria-selected'),'true');
  await bulk('hide').click();
  assert.equal(await toggle(leaf.id,'visibility').getAttribute('aria-pressed'),'false');assert.equal(await toggle(other.id,'visibility').getAttribute('aria-pressed'),'false');
  assert.equal(await bulk('hide').isDisabled(),true);
  await page.locator('#undo').click();assert.equal(await toggle(leaf.id,'visibility').getAttribute('aria-pressed'),'true');assert.equal(await toggle(other.id,'visibility').getAttribute('aria-pressed'),'true');
  await bulk('lock').click();assert.equal(await toggle(leaf.id,'lock').getAttribute('aria-pressed'),'true');assert.equal(await toggle(other.id,'lock').getAttribute('aria-pressed'),'true');
  assert.equal(await bulk('hide').isDisabled(),true);
  await bulk('unlock').click();assert.equal(await toggle(leaf.id,'lock').getAttribute('aria-pressed'),'false');assert.equal(await toggle(other.id,'lock').getAttribute('aria-pressed'),'false');
  await select('invert').click();assert.equal(await page.locator('#layersTree .layer-row[aria-selected="true"]').count(),0);
  const search=page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
  await search.fill('Mély');await select('matches').click();
  assert.equal(await page.locator('#layersTree .layer-row[aria-selected="true"]').count(),2);
  assert.equal(await row(section.id).getAttribute('aria-selected'),'false','search ancestors are not selected as matching results');
  await select('clear').click();assert.equal(await page.locator('#layersTree .layer-row[aria-selected="true"]').count(),0);
  assert.deepEqual(fixture.saveWrites,[]);assert.deepEqual(errors,[]);
});

test('page text replacement requires a fresh preview, protects locked content and saves separately from publishing',async t=>{
  const fixture=startServer({deep:2});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const id=fixture.first.leaf.id,row=page.locator(`.layer-row[data-node-id="${id}"]`),lock=page.locator(`.layer-lock-toggle[data-node-id="${id}"]`);
  const content=page.locator(`.page-canvas .node[data-node-id="${id}"]`);
  const replace=page.locator('#pageTextReplace'),status=page.locator('#pageTextReplaceStatus'),apply=page.locator('#pageTextApply');
  await replace.locator('summary').click();await page.locator('#pageTextSearch').fill('Tartalom');await page.locator('#pageTextReplacement').fill('Márka szövege');
  assert.equal(await apply.isDisabled(),true);
  await replace.getByRole('button',{name:'Csere előnézete'}).click();assert.equal(await apply.isEnabled(),true);
  assert.match(await status.textContent(),/1 találat/);assert.match(await content.textContent(),/Tartalom/);
  await lock.click();await apply.click();
  assert.match(await status.textContent(),/megváltozott/);assert.equal(await apply.isDisabled(),true);assert.match(await content.textContent(),/Tartalom/);
  await lock.click();await row.click();await page.locator('#pageTextScope').selectOption('selection');
  await replace.getByRole('button',{name:'Csere előnézete'}).click();assert.equal(await apply.isEnabled(),true);
  await apply.click();assert.match(await content.textContent(),/Márka szövege/);assert.equal(fixture.saveWrites.length,0);
  await page.locator('#undo').click();assert.match(await content.textContent(),/Tartalom/);
  await page.locator('#redo').click();assert.match(await content.textContent(),/Márka szövege/);
  await page.locator('#save').click();await until(()=>fixture.saveWrites.length===1,'explicit save missing');
  assert.equal(Boolean(fixture.saveWrites[0].publish),false);
  assert.equal(fixture.saveWrites[0].document.pages[fixture.first.page.id].nodes[id].props.text,'Márka szövege');
  assert.equal(fixture.saveWrites[0].document.pages[fixture.second.page.id].nodes[fixture.second.leaf.id].props.text,'Tartalom');
  assert.deepEqual(errors,[]);
});

test('bulk motion uses canonical layer order, mobile overrides, one undo and explicit Save',async t=>{
  const fixture=startServer({deep:2});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const section=fixture.first.section,ids=section.children;
  assert.equal(ids.length,2);
  const row=id=>page.locator(`.layer-row[data-node-id="${id}"]`),node=id=>page.locator(`.page-canvas .node[data-node-id="${id}"]`);
  await page.locator('#layerWorkControls > summary').click();await row(section.id).click();
  await page.locator('#layerWorkControls [data-layer-select="children"]').click();
  await page.locator('.canvas-device-btn[data-device="mobile"]').click();
  if(await page.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await page.locator('#openInspector').click();
  const group=page.locator('.bulk-motion-controls');
  await group.waitFor();
  if(await group.locator('.inspector-group-title').getAttribute('aria-expanded')==='false')await group.locator('.inspector-group-title').click();
  const field=key=>group.locator(`[data-bulk-motion-field="${key}"]`);
  await field('animationName').selectOption('sanci-entry-left');
  await field('animationDuration').selectOption('600ms');
  await field('delayMode').selectOption('reverse');
  await group.locator('[data-bulk-motion-apply]').click();
  assert.equal(await node(ids[0]).evaluate(el=>el.style.animationDelay),'80ms');
  assert.equal(await node(ids[1]).evaluate(el=>el.style.animationDelay),'0ms');
  assert.equal(await node(ids[0]).evaluate(el=>getComputedStyle(el).animationName),'none','authoring does not auto-play');
  await page.locator('#undo').click();
  assert.equal(await node(ids[0]).evaluate(el=>el.style.animationName),'');
  await page.locator('#redo').click();
  assert.equal(await node(ids[0]).evaluate(el=>el.style.animationName),'sanci-entry-left');
  assert.equal(fixture.saveWrites.length,0);
  await page.locator('#save').click();await until(()=>fixture.saveWrites.length===1,'explicit save missing');
  const saved=fixture.saveWrites[0].document.pages[fixture.first.page.id];
  assert.equal(saved.nodes[ids[0]].responsive.mobile.animationDelay,'80ms');
  assert.equal(saved.nodes[ids[1]].responsive.mobile.animationDelay,'0ms');
  assert.equal(saved.nodes[ids[0]].responsive.desktop.animationName,undefined);
  assert.equal(Boolean(fixture.saveWrites[0].publish),false);
  assert.deepEqual(errors,[]);
});

test('structured table text replacement displays field previews, one undo and explicit Save',async t=>{
  const fixture=startServer({deep:0,structured:true});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const table=page.locator(`.page-canvas .node[data-node-id="${fixture.first.table.id}"]`);
  const replace=page.locator('#pageTextReplace'),status=page.locator('#pageTextReplaceStatus');
  await replace.locator('summary').click();await page.locator('#pageTextSearch').fill('Márka');await page.locator('#pageTextReplacement').fill('Új márka');
  await replace.getByRole('button',{name:'Csere előnézete'}).click();
  assert.match(await status.textContent(),/3 találat/);
  assert.match(await replace.locator('#pageTextReplaceResults').textContent(),/2\. sor \/ 2\. oszlop/);
  assert.doesNotMatch(await table.textContent(),/Új márka/);
  await page.locator('#pageTextApply').click();assert.match(await table.textContent(),/Új márka/);
  assert.equal(fixture.saveWrites.length,0);
  await page.locator('#undo').click();assert.doesNotMatch(await table.textContent(),/Új márka/);
  await page.locator('#redo').click();assert.match(await table.textContent(),/Új márka/);
  await page.locator('#save').click();await until(()=>fixture.saveWrites.length===1,'explicit save missing');
  assert.equal(Boolean(fixture.saveWrites[0].publish),false);
  assert.deepEqual(fixture.saveWrites[0].document.pages[fixture.first.page.id].nodes[fixture.first.table.id].props.rows,[['Új márka','Más'],['Adat','Új márka']]);
  assert.deepEqual(errors,[]);
});

test('text replacement whole-word and layer-name options are explicit, undoable and draft only',async t=>{
  const fixture=startServer({deep:2});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const id=fixture.first.leaf.id,row=page.locator(`.layer-row[data-node-id="${id}"]`),content=page.locator(`.page-canvas .node[data-node-id="${id}"]`);
  const replace=page.locator('#pageTextReplace'),status=page.locator('#pageTextReplaceStatus'),apply=page.locator('#pageTextApply');
  await replace.locator('summary').click();await row.click();await page.locator('#pageTextScope').selectOption('selection');
  await page.locator('#pageTextSearch').fill('szöveg');await page.locator('#pageTextReplacement').fill('felirat');
  await page.locator('#pageTextTarget').selectOption('names');await page.locator('#pageTextWholeWord').check();
  await replace.getByRole('button',{name:'Csere előnézete'}).click();assert.match(await status.textContent(),/1 találat/);
  assert.equal(await apply.isEnabled(),true);
  await page.locator('#pageTextWholeWord').uncheck();assert.equal(await apply.isDisabled(),true);
  await page.locator('#pageTextWholeWord').check();await replace.getByRole('button',{name:'Csere előnézete'}).click();
  await apply.click();assert.match(await row.textContent(),/felirat/);assert.match(await content.textContent(),/Tartalom/);
  await page.locator('#undo').click();assert.match(await row.textContent(),/szöveg/);
  await page.locator('#redo').click();assert.match(await row.textContent(),/felirat/);
  assert.equal(fixture.saveWrites.length,0);await page.locator('#save').click();await until(()=>fixture.saveWrites.length===1,'explicit save missing');
  assert.match(fixture.saveWrites[0].document.pages[fixture.first.page.id].nodes[id].name,/felirat/);
  assert.equal(fixture.saveWrites[0].document.pages[fixture.first.page.id].nodes[id].props.text,'Tartalom');
  assert.equal(Boolean(fixture.saveWrites[0].publish),false);assert.deepEqual(errors,[]);
});

test('maximum valid layer tree mounts a bounded row window and preserves selection across filtering',async t=>{
  const fixture=startServer({deep:1,firstSiblings:995});
  await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
  const {page,errors}=await openPage(t,fixture,fixture.first.page.id);
  const root=page.locator('#layersTree'),last=fixture.first.page.nodes[fixture.first.page.nodes[fixture.first.page.rootId].children.at(-1)];
  assert.equal(Object.keys(fixture.first.page.nodes).length,1000,'the fixture reaches the maximum valid page node count');
  assert.equal(await root.getAttribute('role'),'tree');
  assert.ok(await root.locator('.layer-row').count()<=56,'the maximum valid page is represented by a bounded visible window');
  assert.ok(await root.locator('.layer-row').count()<fixture.first.page.nodes[fixture.first.page.rootId].children.length);
  assert.equal(await root.locator('.layer-row').first().getAttribute('aria-level'),'1');
  await root.locator(`.layer-row[data-node-id="${fixture.first.page.rootId}"]`).focus();
  await page.keyboard.press('End');
  await page.waitForFunction(id=>document.activeElement?.dataset?.nodeId===id,last.id);
  const lastRow=root.locator(`.layer-row[data-node-id="${last.id}"]`);
  await lastRow.waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.nodeId),last.id,'End reaches and mounts an offscreen final sibling');
  assert.equal(await lastRow.getAttribute('aria-posinset'),String(fixture.first.page.nodes[fixture.first.page.rootId].children.length));
  await root.evaluate(el=>{el.scrollTop=el.scrollHeight;el.dispatchEvent(new Event('scroll'))});
  await delay(80);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.nodeId),last.id,'manual scrolling preserves keyboard focus on a pinned offscreen row');
  assert.ok(await root.locator('.layer-row').count()<=56,'scrolling does not grow the mounted DOM');
  const firstSibling=fixture.first.page.nodes[fixture.first.page.nodes[fixture.first.page.rootId].children[0]];
  await root.evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new Event('scroll'))});await delay(60);
  const dragBox=await root.locator(`.layer-row[data-node-id="${firstSibling.id}"] .layer-drag-handle`).boundingBox();
  assert.ok(dragBox,'the off-window drag source mounts when its row is scrolled into view');
  await page.mouse.move(dragBox.x+dragBox.width/2,dragBox.y+dragBox.height/2);await page.mouse.down();
  await page.mouse.move(dragBox.x+dragBox.width/2+12,dragBox.y+dragBox.height/2);
  await root.evaluate(el=>{el.scrollTop=el.scrollHeight;el.dispatchEvent(new Event('scroll'))});await delay(80);
  assert.equal(await root.locator(`.layer-row[data-node-id="${firstSibling.id}"]`).getAttribute('class').then(value=>value.includes('dragging')),true,'scrolling a live drag keeps its captured source row mounted');
  const finalRow=root.locator(`.layer-row[data-node-id="${last.id}"]`),finalBox=await finalRow.boundingBox();
  assert.ok(finalBox,'the offscreen drop target mounts after scrolling the virtual tree');
  await page.mouse.move(finalBox.x+Math.min(80,finalBox.width/2),finalBox.y+2);
  assert.equal(await finalRow.getAttribute('data-layer-drop'),'before','the actual off-window pointer selects the intended insertion boundary');
  await page.mouse.up();
  await page.waitForFunction(({firstId,lastId})=>{const first=document.querySelector(`#layersTree .layer-row[data-node-id="${firstId}"]`),last=document.querySelector(`#layersTree .layer-row[data-node-id="${lastId}"]`);return first&&last&&Number(first.getAttribute('aria-posinset'))===Number(last.getAttribute('aria-posinset'))-1},{firstId:firstSibling.id,lastId:last.id});
  assert.deepEqual(fixture.saveWrites,[],'the confirmed virtualized drop changes only the unsaved draft');
  await root.locator('.layer-row').first().focus();await page.keyboard.press('End');
  await page.waitForFunction(id=>document.activeElement?.dataset?.nodeId===id,last.id);
  const selectedOffscreen=root.locator(`.layer-row[data-node-id="${last.id}"]`);
  assert.equal(await selectedOffscreen.getAttribute('aria-selected'),'true','the final sibling is selected before filtering');
  const search=page.getByRole('searchbox',{name:'Réteg keresése név, típus vagy tartalom alapján'});
  const firstSearchTarget=fixture.first.page.nodes[fixture.first.page.nodes[fixture.first.page.rootId].children[1]];
  await search.fill(firstSearchTarget.name);
  assert.equal(await root.locator('.layer-row').count(),2,'search resolves a node outside the previously mounted window');
  assert.equal(await root.locator(`.layer-row[data-node-id="${last.id}"]`).count(),0,'search temporarily filters the selected offscreen row');
  await search.fill('');
  const restoredSelection=root.locator(`.layer-row[data-node-id="${last.id}"]`);
  await restoredSelection.waitFor();
  assert.equal(await restoredSelection.getAttribute('aria-selected'),'true','clearing search restores the persistent selection');
  assert.equal(await restoredSelection.getAttribute('tabindex'),'0','the restored selection remains the tree keyboard entry point');
  assert.ok(await root.locator('.layer-row').count()<=56,'restoring selection does not mount the full page');
  assert.deepEqual(fixture.saveWrites,[],'virtual navigation and search do not save or publish');
  assert.deepEqual(errors,[]);
});

test('Inspector group clipboard clears on a matching-session account change with colliding node IDs',async t=>{
 const fixture=startServer({deep:1,firstGroupStyle:{width:'321px',height:'80px'},namedPropertyGroupPresetsFixture:true});
 await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
 const {page,errors}=await openPage(t,fixture,fixture.first.page.id,'user-a');
 const row=page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`);
 await row.click();
 if(!await page.locator('#inspectorTabDesign').isVisible())await page.locator('#openInspector').click();
 await page.locator('#inspectorTabDesign').click();
 const group=page.locator('#inspectorGroupCopy');
 // Regression: a synchronous selection change can precede the browser's
 // asynchronous details toggle event. The actual old DOM owns visibility.
 await group.evaluate(el=>{el.open=true;const select=el.querySelector('#inspectorGroupCopySelect');select.value='size';select.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal(await group.evaluate(el=>el.open),true,'clipboard disclosure survives same-task subtree rebuild');
 await group.locator(':scope > summary').click();await group.locator(':scope > summary').click();
 await group.locator('#inspectorGroupCopySelect').selectOption('size');
 await group.locator('#inspectorGroupCopyButton').click();
 assert.match(await group.locator('#inspectorGroupCopyReceipt').textContent(),/Méret.*2 mező/);
 const library=group.locator('#inspectorNamedPropertyPresets');await library.locator(':scope > summary').click();
 await library.locator('#propertyPresetLibraryName').fill('Első saját méret');
 await library.locator('#saveNamedPropertyGroupPreset').click();
 await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
 assert.equal(fixture.getPreferences('user-a').namedPropertyGroupPresets[0].label,'Első saját méret');

 const transfer=library.locator('#namedPropertyPresetTransfer');await transfer.locator(':scope > summary').click();
 const downloads=[];page.on('download',file=>downloads.push(file.suggestedFilename()));
 await page.context().addCookies([{name:'test_user',value:'user-b',url:`http://127.0.0.1:${fixture.server.address().port}`}]);
 await transfer.locator('#exportNamedPropertyPresets').click();
 await page.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));
 assert.equal(await page.locator('#inspectorGroupCopy').count(),0,'prior account clipboard UI is removed immediately');
 assert.equal(await page.locator('#inspectorNamedPropertyPresets').count(),0,'prior account named preset UI is removed immediately');
 assert.deepEqual(downloads,[],'stale previous-account export never initiates a download');
 assert.equal(await page.locator('#save').isDisabled(),true);
 assert.deepEqual(fixture.saveWrites,[]);
 const second=await openPage(t,fixture,fixture.first.page.id,'user-b');
 await second.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();
 if(!await second.page.locator('#inspectorTabDesign').isVisible())await second.page.locator('#openInspector').click();
 await second.page.locator('#inspectorTabDesign').click();
 const secondGroup=second.page.locator('#inspectorGroupCopy');await secondGroup.locator(':scope > summary').click();
 assert.match(await secondGroup.locator('#inspectorGroupCopyReceipt').textContent(),/Nincs másolt csoport/);
 assert.equal(await secondGroup.locator('#inspectorGroupPasteButton').isDisabled(),true);
 const secondLibrary=secondGroup.locator('#inspectorNamedPropertyPresets');await secondLibrary.locator(':scope > summary').click();
 assert.match(await secondLibrary.locator('#propertyPresetLibrarySelect option').textContent(),/Nincs saját minta/);
 assert.equal(await secondLibrary.locator('#applyNamedPropertyGroupPreset').isDisabled(),true);
 assert.deepEqual(fixture.getPreferences('user-b').namedPropertyGroupPresets,[]);

 assert.deepEqual(errors,[]);assert.deepEqual(second.errors,[]);
});

test('private appearance preset export never downloads the previous account after a real session switch',async t=>{
 const fixture=startServer({deep:1,firstGroupStyle:{width:'321px',backgroundColor:'#123456',borderRadius:'12px'},namedPropertyGroupPresetsFixture:true});
 await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
 const {page,errors}=await openPage(t,fixture,fixture.first.page.id,'user-a');
 const row=page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`);await row.click();
 if(!await page.locator('#inspectorTabDesign').isVisible())await page.locator('#openInspector').click();await page.locator('#inspectorTabDesign').click();
 const library=page.locator('#inspectorNamedStylePresets');await library.locator(':scope > summary').click();await library.locator('#stylePresetLibraryName').fill('Első saját megjelenés');await library.locator('#saveNamedStylePreset').click();
 await library.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
 const saved=fixture.getPreferences('user-a').namedStylePresets;assert.equal(saved[0].label,'Első saját megjelenés');assert.equal(saved[0].entries.find(x=>x.key==='backgroundColor').value,'#123456');assert.equal(saved[0].entries.some(x=>x.key==='width'),false);
 const transfer=library.locator('#namedStylePresetTransfer');await transfer.locator(':scope > summary').click();const downloads=[];page.on('download',file=>downloads.push(file.suggestedFilename()));
 await page.context().addCookies([{name:'test_user',value:'user-b',url:`http://127.0.0.1:${fixture.server.address().port}`}]);
 await transfer.locator('#exportNamedStylePresets').click();
 await page.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));
 assert.equal(await page.locator('#inspectorNamedStylePresets').count(),0);assert.equal(await page.locator('#inspectorNamedStyleMultiApply').count(),0);assert.deepEqual(downloads,[]);assert.equal(await page.locator('#save').isDisabled(),true);assert.deepEqual(fixture.saveWrites,[]);
 const second=await openPage(t,fixture,fixture.first.page.id,'user-b');
 await second.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();if(!await second.page.locator('#inspectorTabDesign').isVisible())await second.page.locator('#openInspector').click();await second.page.locator('#inspectorTabDesign').click();
 const secondLibrary=second.page.locator('#inspectorNamedStylePresets');await secondLibrary.locator(':scope > summary').click();assert.match(await secondLibrary.locator('#stylePresetLibrarySelect option').textContent(),/Nincs saját megjelenésminta/);
 assert.equal(await secondLibrary.locator('#exportNamedStylePresets').isDisabled(),true);assert.deepEqual(fixture.getPreferences('user-b').namedStylePresets,[]);assert.deepEqual(fixture.getPreferences('user-a').namedStylePresets,saved);assert.deepEqual(errors,[]);assert.deepEqual(second.errors,[]);
});

test('private responsive appearance preset export never downloads the previous account after a real session switch',async t=>{
 const fixture=startServer({deep:1,firstGroupStyle:{width:'321px',backgroundColor:'#123456',borderRadius:'12px'},namedPropertyGroupPresetsFixture:true});
 await new Promise(done=>fixture.server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>fixture.server.close(done)));
 const {page,errors}=await openPage(t,fixture,fixture.first.page.id,'user-a');
 const row=page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`);await row.click();
 if(!await page.locator('#inspectorTabDesign').isVisible())await page.locator('#openInspector').click();await page.locator('#inspectorTabDesign').click();
 const library=page.locator('#inspectorNamedResponsiveStylePresets');await library.locator(':scope > summary').click();await library.locator('#responsiveStylePresetLibraryName').fill('Első saját többnézetes');await library.locator('#saveNamedResponsiveStylePreset').click();
 await library.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
 const saved=fixture.getPreferences('user-a').namedResponsiveStylePresets;assert.equal(saved[0].label,'Első saját többnézetes');assert.equal(saved[0].shared.find(x=>x.key==='backgroundColor').value,'#123456');assert.equal(saved[0].shared.some(x=>x.key==='width'),false);
 const transfer=library.locator('#namedResponsiveStylePresetTransfer');await transfer.locator(':scope > summary').click();const downloads=[];page.on('download',file=>downloads.push(file.suggestedFilename()));
 await page.context().addCookies([{name:'test_user',value:'user-b',url:`http://127.0.0.1:${fixture.server.address().port}`}]);
 await transfer.locator('#exportNamedResponsiveStylePresets').click();
 await page.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent?.includes('Fiók megváltozott'));
 assert.equal(await page.locator('#inspectorNamedResponsiveStylePresets').count(),0);assert.equal(await page.locator('#inspectorNamedPresetCatalog').count(),0);assert.deepEqual(downloads,[]);assert.equal(await page.locator('#save').isDisabled(),true);assert.deepEqual(fixture.saveWrites,[]);
 const second=await openPage(t,fixture,fixture.first.page.id,'user-b');
 await second.page.locator(`#layersTree .layer-row[data-node-id="${fixture.first.section.id}"]`).click();if(!await second.page.locator('#inspectorTabDesign').isVisible())await second.page.locator('#openInspector').click();await second.page.locator('#inspectorTabDesign').click();
 const secondLibrary=second.page.locator('#inspectorNamedResponsiveStylePresets');await secondLibrary.locator(':scope > summary').click();assert.match(await secondLibrary.locator('#responsiveStylePresetLibrarySelect option').textContent(),/Nincs saját többnézetes minta/);
 assert.equal(await secondLibrary.locator('#exportNamedResponsiveStylePresets').isDisabled(),true);assert.deepEqual(fixture.getPreferences('user-b').namedResponsiveStylePresets,[]);assert.deepEqual(fixture.getPreferences('user-a').namedResponsiveStylePresets,saved);assert.deepEqual(errors,[]);assert.deepEqual(second.errors,[]);
});
