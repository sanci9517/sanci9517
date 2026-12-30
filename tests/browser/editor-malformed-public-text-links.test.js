import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const publicDir=resolve(import.meta.dirname,'../../public');

test('published page and Canvas handle malformed text, links and CSS without Save or Publish',async t=>{
  const state=createEditorState(createDocument(undefined,{modern:true}));
  const pageId=state.document.activePageId, rootId=state.document.pages[pageId].rootId;
  const add=type=>{
    execute(state,{type:'element.add',payload:{type,parentId:rootId}});
    return state.selection.primaryId;
  };
  const corruptedHeadingId=add(NODE_TYPES.HEADING);
  const buttonId=add(NODE_TYPES.BUTTON);
  const linkId=add(NODE_TYPES.LINK);
  const validLinkId=add(NODE_TYPES.LINK);
  const intactHeadingId=add(NODE_TYPES.HEADING);
  const authoredButtonId=add(NODE_TYPES.BUTTON);
  const injectedHeadingId=add(NODE_TYPES.HEADING);
  const page=state.document.pages[pageId];
  const invalid={toString:null};
  // An old published snapshot may have malformed child collections or IDs.
  // Neither may discard healthy siblings or turn a read-only page into a 404.
  page.nodes[corruptedHeadingId].children=invalid;
  page.nodes[rootId].children.splice(1,0,invalid);
  page.nodes[corruptedHeadingId].props={text:invalid};
  page.nodes[corruptedHeadingId].style={color:invalid,border:invalid,background:invalid,backgroundSize:invalid,margin:invalid,radius:invalid,fontSize:invalid,x:invalid,padding:'12px',height:'38px'};
  page.nodes[buttonId].responsive={mobile:{width:invalid,padding:'8px'}};
  page.nodes[buttonId].props={text:'Biztonságos gomb',url:invalid};
  page.nodes[linkId].props={text:'Biztonságos hivatkozás',href:invalid};
  page.nodes[validLinkId].props={text:'Érvényes cél',href:'/p/valid'};
  page.nodes[intactHeadingId].props={text:'A teljes oldal megmarad'};
  page.nodes[injectedHeadingId].props={text:'Biztonságos címsor'};
  page.nodes[injectedHeadingId].style={color:'red;background-image:url(/malformed-css-probe.png)',textShadow:'0 0 2px red; color:red'};
  page.nodes[authoredButtonId].metadata={...page.nodes[authoredButtonId].metadata,contentVersion:1};
  page.nodes[authoredButtonId].props={text:'Sérült authored CTA',href:invalid};
  let writes=0,unsafeRequests=0;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');if(url.pathname==='/malformed-css-probe.png')unsafeRequests++;
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(req.method!=='GET'&&req.method!=='HEAD')writes++;
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Biztonságos oldal',description:'',content:page}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Biztonságos oldal'}});
    const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname;
    const filename=resolve(publicDir,'.'+path);
    if(!filename.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{
      res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(filename)]||'application/octet-stream');
      res.end(await readFile(filename));
    }catch{res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const tab=await browser.newPage({viewport:{width:390,height:800}});
  const errors=[];tab.on('pageerror',err=>errors.push(err.message));
  await tab.goto('http://127.0.0.1:'+server.address().port+'/p/test');
  const root=selector=>tab.locator('[data-node-id="'+selector+'"]');
  await root(intactHeadingId).waitFor({timeout:20000});
  assert.equal((await root(intactHeadingId).textContent()).trim(),'A teljes oldal megmarad');
  assert.equal((await root(corruptedHeadingId).textContent()).trim(),'','bad text must not be coerced to an object label');
  assert.equal(await root(corruptedHeadingId).evaluate(el=>el.style.padding),'12px','valid CSS on the same malformed node is preserved');
  // The modern authored root now explicitly emits only a trusted inherited
  // heading fallback, even when stored child values are malformed. Verify the
  // CSSOM and actual paint, rather than expecting absence of the safe rule.
  const colorEvidence=await root(corruptedHeadingId).evaluate(el=>({inline:el.style.color,computed:getComputedStyle(el).color,root:getComputedStyle(el.closest('.visual-root-authored')).color,shadow:getComputedStyle(el).textShadow,serialized:el.getAttribute('style')}));
  assert.equal(colorEvidence.inline,'inherit','malformed CSS is discarded; only the trusted authored fallback is emitted');
  assert.equal(colorEvidence.root,'rgb(24, 35, 53)');assert.equal(colorEvidence.computed,colorEvidence.root,'actual safe authored root foreground');assert.equal(colorEvidence.shadow,'none');
  assert.doesNotMatch(colorEvidence.serialized,/\[object Object\]|toString|null/,'malformed JSON never reaches CSS');
  const injection=await root(injectedHeadingId).evaluate(el=>({inline:el.style.color,computed:getComputedStyle(el).color,shadow:getComputedStyle(el).textShadow,background:getComputedStyle(el).backgroundImage,serialized:el.getAttribute('style')}));
  assert.equal(injection.inline,'inherit');assert.equal(injection.computed,colorEvidence.root);assert.equal(injection.shadow,'none');assert.equal(injection.background,'none');assert.doesNotMatch(injection.serialized,/red|malformed-css-probe|background-image/);assert.equal(unsafeRequests,0,'neither invalid explicit color nor shadow starts an injected CSS fetch');
  assert.equal(await root(corruptedHeadingId).evaluate(el=>el.style.border),'','malformed legacy border must not become CSS');
  assert.equal(await root(buttonId).evaluate(el=>el.style.padding),'8px','valid mobile CSS survives a malformed responsive width');
  assert.equal(await root(buttonId).evaluate(el=>el.style.width),'','malformed responsive width must not become public CSS');
  assert.equal((await root(buttonId).textContent()).trim(),'Biztonságos gomb');
  assert.equal(await root(buttonId).getAttribute('href'),null,'malformed URL cannot become a clickable button');
  assert.equal((await root(linkId).textContent()).trim(),'Biztonságos hivatkozás');
  assert.equal(await root(linkId).getAttribute('href'),null,'malformed URL cannot become a clickable link');
  assert.equal(await root(validLinkId).getAttribute('href'),'/p/valid','valid same-site links stay clickable');
  assert.equal(await root(authoredButtonId).evaluate(el=>el.tagName),'BUTTON',
    'malformed authored CTA data must not render as an anchor');
  assert.equal(await root(authoredButtonId).getAttribute('href'),null,
    'malformed persisted authored CTA URL cannot become a clickable public link');
  assert.equal((await root(authoredButtonId).textContent()).trim(),'Sérült authored CTA',
    'malformed CTA preserves its safe visible label');
  const canvas=await tab.evaluate(async()=>{
    const {applyNodeStyle}=await import('/editor-v2/core/canvas-engine.js?v=20261205-public-parity-v1');
    const invalid={toString:null};
    const element=document.createElement('div');
    applyNodeStyle(element,{type:'heading',style:{color:invalid,border:invalid,backgroundAssetId:invalid,x:invalid,padding:'14px',height:'42px'},responsive:{mobile:{width:invalid}}},'mobile');
    return {padding:element.style.padding,height:element.style.height,color:element.style.color,border:element.style.border,width:element.style.width,left:element.style.left};
  });
  assert.deepEqual(canvas,{padding:'14px',height:'42px',color:'',border:'',width:'',left:''},
    'Canvas ignores invalid JSON CSS without changing valid dimensions or persisting defaults');
  const visibility=await tab.evaluate(async()=>{
    const {collectVisibleDescendants,safeNodeChildIds}=await import('/editor-v2/core/visibility.js?v=20261112-safe-node-children');
    const invalid={toString:null};
    const fixture={rootId:'root',nodes:{
      root:{id:'root',children:['a',invalid,42,'b','root','a']},
      a:{id:'a',children:['a','b']},
      b:{id:'b',children:[invalid,null,'c','root']},
      c:{id:'c',children:['a']}
    }};
    return {
      ids:collectVisibleDescendants(fixture,'mobile').map(node=>node.id),
      rootChildCount:fixture.nodes.root.children.length,
      invalidRootChildren:safeNodeChildIds({children:invalid}),
      validChildren:safeNodeChildIds(fixture.nodes.root)
    };
  });
  assert.deepEqual(visibility,{ids:['a','b','c'],rootChildCount:6,invalidRootChildren:[],validChildren:['a','b','root','a']},
    'Canvas/public visibility traversal ignores malformed child data without changing the saved tree');
  assert.deepEqual(errors,[],'malformed persisted data must not abort public page rendering or Canvas style calculation');
  // Older imports can contain self-references, back-edges, root references,
  // or duplicated child IDs. The public renderer must visit each node once,
  // like Canvas visibility, and keep healthy siblings without rewriting data.
  // A leaf heading with a broken reference to a later healthy root sibling
  // must not consume that sibling before its own root-level turn to render.
  page.nodes[corruptedHeadingId].children=[corruptedHeadingId,intactHeadingId];
  page.nodes[intactHeadingId].children=[intactHeadingId,buttonId];
  page.nodes[rootId].children.push(rootId,buttonId);
  await tab.reload();
  await root(intactHeadingId).waitFor({timeout:20000});
  assert.equal((await root(intactHeadingId).textContent()).trim(),'A teljes oldal megmarad');
  assert.equal(await root(intactHeadingId).count(),1,'self-cycle does not duplicate its heading');
  assert.equal(await root(buttonId).count(),1,'duplicate root child and back-edge render button only once');
  assert.equal(await root(validLinkId).count(),1,'valid sibling survives cyclic legacy references');
  assert.deepEqual(errors,[],'cyclic and duplicate child references cannot crash public rendering');
  assert.deepEqual(page.nodes[intactHeadingId].children,[intactHeadingId,buttonId],'read-only rendering preserves the cyclic Page Model');
  assert.deepEqual(page.nodes[corruptedHeadingId].children,[corruptedHeadingId,intactHeadingId],
    'invalid leaf child reference is neither consumed nor silently persisted away');
  // An authored content leaf ignores its saved child pointers too. The older
  // legacy-heading regression above alone would miss this eager traversal bug.
  page.nodes[corruptedHeadingId].metadata={...page.nodes[corruptedHeadingId].metadata,contentVersion:1};
  await tab.reload();
  await root(intactHeadingId).waitFor({timeout:20000});
  assert.equal(await root(intactHeadingId).count(),1,
    'authored heading with a corrupt child edge must not consume a healthy root sibling');
  assert.equal((await root(intactHeadingId).textContent()).trim(),'A teljes oldal megmarad');
  assert.equal(await root(buttonId).count(),1,'other root siblings remain visible with authored leaf corruption');
  assert.deepEqual(errors,[],'authored leaf child pointers cannot cause public page errors');
  // The root itself may have a corrupted collection in a legacy snapshot.
  // A safe empty-page fallback is correct; displaying a 404 is not.
  page.nodes[rootId].children=invalid;
  await tab.reload();
  await tab.locator('.builder-text').waitFor({timeout:20000});
  assert.match(await tab.locator('.builder-text').textContent(),/oldalnak még nincs tartalma/i);
  assert.deepEqual(errors,[],'a malformed root must not generate an unhandled page error');
  assert.equal(writes,0,'rendering public content must never Save or Publish');assert.equal(unsafeRequests,0,'no malicious CSS request throughout all corrupted model reloads');
});

test('D-07 Editor rejects corrupt Page Model child lists safely without rewriting them',async t=>{
  const state=createEditorState(createDocument());
  const pageId=state.document.activePageId,rootId=state.document.pages[pageId].rootId;
  const validPage=structuredClone(state.document.pages[pageId]);
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.SECTION,parentId:rootId}});
  const sectionId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:rootId,props:{text:'Safer sibling'}}});
  const headingId=state.selection.primaryId;
  const page=state.document.pages[pageId],invalid={toString:null};
  const validHeading=structuredClone(page.nodes[headingId]);
  page.nodes[sectionId].children=invalid;
  page.nodes[rootId].children.push(invalid,'missing-node');
  const persisted=JSON.stringify(state.document),writes=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');if(url.pathname==='/malformed-css-probe.png')unsafeRequests++;
    const json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}));};
    if(req.method!=='GET'&&req.method!=='HEAD')writes.push(`${req.method} ${url.pathname}`);
    if(url.pathname==='/api/admin/pages')return json(url.searchParams.has('archived')?[]:[{id:pageId,slug:'test',title:'Tesztoldal',description:'',content:state.document,isPublished:false,revision:1}]);
    if(url.pathname==='/api/admin/editor')return json({page:{id:pageId,slug:'test',title:'Tesztoldal',description:'',document:state.document,publishedRevisionId:null},revisions:[{id:'r1',version:1}]});
    if(url.pathname.startsWith('/api/'))return json({});
    const filename=resolve(publicDir,'.'+url.pathname);
    if(!filename.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{
      res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(filename)]||'application/octet-stream');
      res.end(await readFile(filename));
    }catch{return res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  t.after(async()=>new Promise(done=>server.close(done)));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(()=>browser.close());
  const tab=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  tab.on('pageerror',error=>errors.push(error.message));
  const assertSafeLoadFailure=async(label,...categories)=>{
    await tab.waitForFunction(()=>/Oldalbetöltési hiba — az aktuális oldal és a helyi módosítások megmaradnak\./.test(document.querySelector('#saveStatus')?.textContent||''),null,{timeout:5000});
    assert.match(await tab.locator('#saveStatus').textContent(),/Oldalbetöltési hiba — az aktuális oldal és a helyi módosítások megmaradnak\./,
      `${label}: the prior page and local edits remain available`);
    await tab.waitForFunction(()=>window.__sanciEditorDiagnostics?.entries?.some(item=>item.code==='SANCI-VALID-DOC-E001'),null,{timeout:5000});
    const recorded=await tab.evaluate(()=>window.__sanciEditorDiagnostics.entries.filter(item=>item.code==='SANCI-VALID-DOC-E001'));
    assert.equal(recorded.length,1,`${label}: a stable document validation diagnostic is recorded`);
    const prefix='A kiválasztott oldal dokumentuma nem tölthető be; az aktív oldal és a helyi módosítások megmaradtak. Ellenőrzési kategória: ';
    assert.ok(recorded[0].message.startsWith(prefix)&&recorded[0].message.endsWith('.'));
    const reported=recorded[0].message.slice(prefix.length,-1).split(', ');
    const allowed=['Hibás gyermeklista','Hiányzó gyermekhivatkozás','Ismételt gyermekhivatkozás','Hibás elemrekord','Oldalazonosító eltérés','Rétegmélységi korlát','Rétegszám-korlát','Töréspont-regiszter','Hibás oldalszerkezet','Nem támogatott dokumentum'];
    assert.ok(reported.every(x=>allowed.includes(x))&&new Set(reported).size===reported.length);
    for(const category of categories)assert.ok(reported.includes(category),category);
    for(const raw of ['missing-node','foreign-page',pageId,sectionId,headingId])assert.ok(!JSON.stringify(recorded).includes(raw),'raw document identifier must be redacted');
    assert.doesNotMatch(JSON.stringify(recorded),/missing child|\[invalid\]|duplicate child id|invalid node:|foreign-page|maximum hierarchy depth/i,
      `${label}: document internals are not exposed in diagnostics`);
  };
  await tab.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
  await tab.waitForTimeout(1000);
  await assertSafeLoadFailure('corrupt child value and missing reference','Hibás gyermeklista','Hiányzó gyermekhivatkozás');
  assert.deepEqual(errors,[],'corrupt persisted children are handled by the Editor boot error boundary');
  assert.deepEqual(writes,[],'loading invalid data never Saves or Publishes it');
  assert.equal(JSON.stringify(state.document),persisted,'the fixture’s persisted Page Model remains byte-for-byte unchanged');

  // A duplicate valid child ID passes the string/reference checks but makes
  // the saved page non-tree-shaped; the editor must fail closed rather than
  // render the same node twice or silently normalize the imported snapshot.
  page.nodes[sectionId].children=[];
  page.nodes[rootId].children=[sectionId,headingId,headingId];
  const duplicatePersisted=JSON.stringify(state.document);
  await tab.reload();
  await assertSafeLoadFailure('duplicate child references','Ismételt gyermekhivatkozás');
  assert.deepEqual(errors,[],'duplicate persisted children use the controlled boot error state');
  assert.deepEqual(writes,[],'duplicate child validation never Saves or Publishes');
  assert.equal(JSON.stringify(state.document),duplicatePersisted,'duplicate references remain unmodified for recovery');

  page.nodes[rootId].children=[sectionId,headingId];
  for(const malformed of [null,false,true,0,'bad',[]]){
    page.nodes[headingId]=malformed;
    const malformedPersisted=JSON.stringify(state.document);
    await tab.reload();
    await assertSafeLoadFailure('malformed saved node records','Hibás elemrekord');
    assert.deepEqual(errors,[],'malformed node records do not escape the Editor boot error boundary');
    assert.deepEqual(writes,[],'malformed node records are never silently Saved or Published');
    assert.equal(JSON.stringify(state.document),malformedPersisted,'malformed persisted records remain unchanged for recovery');
    page.nodes[headingId]=structuredClone(validHeading);
  }

  for(const malformed of [null,false,true,0,'bad',[]]){
    state.document.pages[pageId]=malformed;
    const malformedPersisted=JSON.stringify(state.document);
    await tab.reload();
    await assertSafeLoadFailure('malformed saved page records','Hibás oldalszerkezet');
    assert.deepEqual(errors,[],'malformed page records do not escape the Editor boot error boundary');
    assert.deepEqual(writes,[],'malformed page records are never silently Saved or Published');
    assert.equal(JSON.stringify(state.document),malformedPersisted,'malformed persisted pages remain unchanged for recovery');
    state.document.pages[pageId]=structuredClone(validPage);
  }

  // These records are objects, so the Editor's shallow canonical-envelope
  // check allows them through. The deep Page Model validator must still fail
  // closed before state creation, revision assignment, or any write.
  for(const malformed of [{},{id:pageId}]){
    state.document.pages[pageId]=malformed;
    const malformedPersisted=JSON.stringify(state.document);
    await tab.reload();
    await assertSafeLoadFailure('incomplete saved page records','Hibás oldalszerkezet');
    assert.deepEqual(errors,[],'incomplete page objects do not escape the Editor boot error boundary');
    assert.deepEqual(writes,[],'incomplete page objects are never silently Saved or Published');
    assert.equal(JSON.stringify(state.document),malformedPersisted,'incomplete persisted pages remain unchanged for recovery');
    state.document.pages[pageId]=structuredClone(validPage);
  }

  // A Page object under the active map key must retain that exact identity;
  // otherwise Editor operations could target another page's API route.
  state.document.pages[pageId]={...structuredClone(validPage),id:'foreign-page'};
  const mismatchedPagePersisted=JSON.stringify(state.document);
  await tab.reload();
  await assertSafeLoadFailure('mismatched persisted Page identities','Oldalazonosító eltérés');
  assert.deepEqual(errors,[],'mismatched Page identity does not escape the Editor boot error boundary');
  assert.deepEqual(writes,[],'mismatched Page identity is never silently Saved or Published');
  assert.equal(JSON.stringify(state.document),mismatchedPagePersisted,'mismatched persisted Page remains unchanged for recovery');
  state.document.pages[pageId]=structuredClone(validPage);

  // Recursive layer-tree consumers need a generous but explicit nesting
  // boundary. A hostile/legacy deep draft must stop at the boot guard instead
  // of escaping as a browser RangeError before the user can recover it.
  const deepPage=state.document.pages[pageId];
  let parent=deepPage.nodes[deepPage.rootId];
  for(let index=0;index<256;index++){
    const child=createNode(NODE_TYPES.SECTION,{parentId:parent.id});
    parent.children.push(child.id);
    deepPage.nodes[child.id]=child;
    parent=child;
  }
  const deepPersisted=JSON.stringify(state.document);
  await tab.reload();
  await assertSafeLoadFailure('over-deep persisted models','Rétegmélységi korlát');
  assert.deepEqual(errors,[],'over-deep persisted models cannot escape as unhandled RangeError');
  assert.deepEqual(writes,[],'the Editor never Saves or Publishes an over-deep persisted model');
  assert.equal(JSON.stringify(state.document),deepPersisted,'the saved model remains intact for explicit recovery');
});
