import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {assertValidEditorDocument} from '../../public/editor-v2/core/validation.js?v=20261205-motion-components-v1';
import {validatePageForPublication} from '../../public/editor-v2/core/authored-content.js?v=20261203-integrations-tiktok-player-v1';

const publicDir=resolve(import.meta.dirname,'../../public');
// The two native tables own their responsive scroll region; no grid expected.
const patterns=[
  ['service-overview','Miben tudunk segíteni?',[3,2,1]],
  ['offer-comparison','Hasonlítsd össze a lehetőségeket',null],
  ['portfolio-case','Projekt címe',[2,2,1]],
  ['process-roadmap','Így épül fel a folyamat',[3,1,1]],
  ['sponsor-logo-grid','Partnerek és támogatók',[6,3,2]],
  ['metric-highlights','Eredmények számokban',[3,2,1]],
  ['product-spotlight','Termék neve',[2,2,1]],
  ['event-agenda','Az esemény programja',null],
  ['article-outline','Cikk címe',[2,1,1]],
  ['contact-directory','Lépj kapcsolatba velünk',[2,2,1]]
];

test('all ten general website sections insert, edit, undo, save, reload, publish and render their responsive content',async t=>{
  const initial=createDocument(createPage({id:'brand-blocks-page',name:'Márkaoldal szekciók',slug:'brand-sections'}),{modern:true});
  initial.siteId='fixture-brand-sections';
  const pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
  let draft=structuredClone(initial),published=structuredClone(initial),revision=1;
  const writes=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'brand-sections',title:'Márkaoldal szekciók',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'brand-sections',title:'Márkaoldal szekciók',description:'',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/admin/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Márkaoldal teszt'}});
    const asset=url.pathname==='/p/brand-sections'?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+asset);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  for(const tab of [editor,viewer]){tab.setDefaultTimeout(15000);tab.on('pageerror',error=>errors.push(error.message));}
  const layer=async id=>{await editor.locator('.rail-btn[data-tab="layers"]').click();await editor.locator(`#layersTree .layer-row[data-node-id="${id}"]`).click()};
  const canvasNode=id=>editor.locator(`#canvas .node[data-node-id="${id}"]`);
  const publishedNode=id=>viewer.locator(`#content-canvas .visual-editor-node[data-node-id="${id}"]`);
  const selectedId=async()=>(await editor.locator('#selection').textContent()).replace('Kijelölés: ','').trim();
  const columns=loc=>loc.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(/\s+/).length);
  const records=[];
  await editor.goto(base+'/editor-v2/index.html');
  await layer(rootId);await editor.locator('.rail-btn[data-tab="elements"]').click();
  const search=editor.locator('#elementSearch'),category=editor.locator('#editorBlockCategory');
  const visibleBlocks=()=>editor.locator('#editorBlockLibrary [data-editor-block-template]').evaluateAll(nodes=>nodes.map(node=>node.dataset.editorBlockTemplate));
  await search.fill('');
  const categoryGroup=editor.locator('#editorBlockLibrary .element-group-title');
  if(await categoryGroup.getAttribute('aria-expanded')==='false')await categoryGroup.click();
  await category.focus();
  await category.press('ArrowDown');assert.equal(await category.inputValue(),'creator');
  await category.press('ArrowDown');assert.equal(await category.inputValue(),'business');
  assert.equal(await category.evaluate(el=>document.activeElement===el),true,'keyboard focus survives category rerender');
  assert.deepEqual(await visibleBlocks(),['partner-intro','creator-media-kit','collaboration-cta','service-overview','offer-comparison','sponsor-logo-grid','metric-highlights']);
  assert.equal(await editor.locator('#editorBlockLibrary [data-editor-block-template][data-block-category="business"]').count(),7);
  await search.fill('offer-comparison');assert.deepEqual(await visibleBlocks(),['offer-comparison']);
  await search.fill('event-agenda');assert.deepEqual(await visibleBlocks(),[]);
  await search.fill('');await category.selectOption('all');
  assert.equal((await visibleBlocks()).length,23);
  assert.equal(await editor.locator('#canvas .node[data-content-type="component"]').count(),0,'catalog filtering never inserts a section');
  assert.equal(writes.length,0,'catalog filtering does not save or publish');
  for(const [id,title,counts] of patterns){
    await layer(rootId);await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill(id);
    const item=editor.locator(`[data-editor-block-template="${id}"]`);
    assert.equal(await item.isEnabled(),true,id+' is exposed by the real palette');await item.click();
    const inserted=await selectedId(),node=canvasNode(inserted);
    await node.waitFor();assert.ok((await node.innerText()).includes(title),id);
    const titleId=await node.locator('.node[data-content-type="heading"]').first().getAttribute('data-node-id');
    const gridId=await node.evaluate(el=>Array.from(el.querySelectorAll('.node')).find(child=>getComputedStyle(child).display==='grid')?.dataset.nodeId);
    assert.equal(Boolean(gridId),Boolean(counts),id+' has the intended native structural layout');
    if(counts)assert.equal(await columns(canvasNode(gridId)),counts[0],id+' desktop layout');
    records.push({id,title,inserted,gridId,titleId,counts});
  }
  const lastId=records.at(-1).inserted,last=canvasNode(lastId);
  await editor.locator('#undo').click();await last.waitFor({state:'detached'});
  await editor.locator('#redo').click();await last.waitFor({state:'attached'});
  assert.equal(await selectedId(),lastId,'one redo restores the entire section with the same model IDs');
  for(const [index,device] of [[1,'tablet'],[2,'mobile']]){
    await editor.locator(`.canvas-device-btn[data-device="${device}"]`).click();
    for(const record of records.filter(r=>r.gridId))assert.equal(await columns(canvasNode(record.gridId)),record.counts[index],record.id+' '+device+' layout');
  }
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  // The actual child content is independently editable, not a baked image.
  const edited=records[0];await layer(edited.titleId);
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
  await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Saját szolgáltatások');
  edited.title='Saját szolgáltatások';assert.match(await canvasNode(edited.inserted).innerText(),/Saját szolgáltatások/);
  assert.equal(writes.length,0,'insertion, edits and undo did not persist or publish');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false);
  assert.doesNotThrow(()=>assertValidEditorDocument(draft));assert.doesNotThrow(()=>validatePageForPublication(draft.pages[pageId]));
  assert.deepEqual(records.map(r=>draft.pages[pageId].nodes[r.inserted].metadata.blockTemplateId),patterns.map(([id])=>id));
  assert.equal(draft.pages[pageId].nodes[edited.titleId].props.text,edited.title);
  await viewer.goto(base+'/p/brand-sections');await viewer.waitForFunction(()=>document.querySelector('#page-title').textContent==='Márkaoldal szekciók');
  for(const r of records)assert.equal(await publishedNode(r.inserted).count(),0,'Save does not publish');
  await editor.reload();for(const r of records)await canvasNode(r.inserted).waitFor();
  assert.match(await canvasNode(edited.inserted).innerText(),/Saját szolgáltatások/,'reload preserves actual content edit');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true);
  await viewer.reload();
  for(const r of records){
    const node=publishedNode(r.inserted);await node.waitFor();
    assert.equal(await node.locator('h2').first().textContent(),r.title);
    if(r.counts)assert.equal(await columns(publishedNode(r.gridId)),r.counts[0],r.id+' published desktop parity');
    assert.equal(await node.locator('img,iframe,video').count(),0,'no invented media');
    if(!r.counts){
      assert.equal(await node.locator('table').count(),1);
      assert.ok(await node.locator('th[scope="col"]').count()>1);
      assert.ok(await node.locator('th[scope="row"]').count()>1);
      assert.equal(await node.locator('.creator-table-scroll[tabindex="0"]').count(),1);
    }
  }
  const article=publishedNode(records.find(r=>r.id==='article-outline').inserted);
  for(const button of await article.locator('[data-page-action="scroll-to"]').all()){
    const target=await button.getAttribute('data-page-action-target');
    assert.equal(await article.locator(`[data-node-id="${target}"]`).count(),1);
  }
  assert.equal(await article.locator('[data-page-action="scroll-to"]').count(),3);
  for(const [index,width] of [[1,820],[2,390]]){
    await viewer.setViewportSize({width,height:900});
    // Observe the actual responsive rerender, not a timing-dependent sleep.
    const sponsor=records.find(r=>r.id==='sponsor-logo-grid');
    await viewer.waitForFunction(({id,count})=>getComputedStyle(document.querySelector(`[data-node-id="${id}"]`)).gridTemplateColumns.split(/\s+/).length===count,{id:sponsor.gridId,count:sponsor.counts[index]});
    for(const r of records.filter(r=>r.gridId))assert.equal(await columns(publishedNode(r.gridId)),r.counts[index],r.id+' published responsive parity');
  }
  for(const r of records)assert.ok(await publishedNode(r.inserted).evaluate(el=>el.scrollWidth<=el.clientWidth+1),r.id+' mobile section has no horizontal clipping');
  const jump=article.getByRole('button',{name:'Összefoglalás',exact:true}),target=await jump.getAttribute('data-page-action-target');
  await jump.click();
  await viewer.waitForFunction(id=>{const rect=document.querySelector(`[data-node-id="${id}"]`).getBoundingClientRect();return rect.top>=-2&&rect.top<innerHeight-20},target);
  assert.deepEqual(errors,[]);
});
