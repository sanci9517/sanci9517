import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {listEditorBlocks,instantiateEditorBlock,captureEditorBlock} from '../../public/editor-v2/core/editor-blocks.js?v=20261202-persistent-components-v1';
import {validatePageForPublication} from '../../public/editor-v2/core/authored-content.js?v=20261203-integrations-tiktok-player-v1';
import {assertValidEditorDocument} from '../../public/editor-v2/core/validation.js?v=20261202-persistent-components-v1';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261202-persistent-components-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261202-persistent-components-v1';
import {validateLibrarySnapshot} from '../../public/editor-v2/core/component-instances.js?v=20261202-persistent-components-v1';

const publicDir=resolve(import.meta.dirname,'../../public');
const ids=['creator-media-kit','highlight-editorial','community-guide','stream-news','collaboration-cta'];
const headlines=['Közös ötletekből születnek a jó tartalmak.','A legjobb pillanatokat érdemes újra átélni.','Találd meg a saját helyed!','A következő közös pillanat','Van egy jó ötleted? Beszéljünk róla!'];
const models=()=>ids.map(id=>instantiateEditorBlock(id));

test('expanded streamer sections are distinct, fully editable authored models without invented links, statistics or media',()=>{
  const entries=listEditorBlocks().filter(item=>ids.includes(item.id));
  assert.deepEqual(entries.map(item=>item.id),ids);
  assert.ok(entries.every(item=>item.version===1&&item.schemaVersion===1&&item.preview.length===2));
  const first=models(),second=models();
  assert.equal(new Set(first.map(block=>block.nodes[block.rootId].style.backgroundColor)).size,ids.length,'each section has its own intentional appearance');
  for(const [index,block] of first.entries()){
    const nodes=Object.values(block.nodes),root=block.nodes[block.rootId];
    assert.equal(root.metadata.blockTemplateId,ids[index]);
    assert.equal(root.parentId,null);
    assert.ok(nodes.every(node=>!Object.hasOwn(second[index].nodes,node.id)),'all instance IDs are new');
    assert.equal(nodes.filter(n=>n.type==='heading'&&Number(n.props.level)===2).length,1);
    assert.equal(nodes.find(n=>n.type==='heading'&&Number(n.props.level)===2).props.text,headlines[index]);
    const grid=nodes.find(node=>node.style.display==='grid');
    assert.equal(grid.responsive.mobile.gridTemplateColumns,'minmax(0, 1fr)');
    for(const node of nodes){
      assert.ok(!node.props.href,'no fictional channel, email or social link');
      assert.ok(!node.props.assetId&&!node.props.src&&!node.props.posterAssetId,'no fake media locator');
      assert.equal(node.component,null);
      assert.doesNotMatch(JSON.stringify(node),/https?:\/\/|data:|javascript:|url\(/i);
      for(const child of node.children)assert.equal(block.nodes[child].parentId,node.id);
      for(const interaction of node.interactions??[])assert.ok(block.nodes[interaction.targetId],'every CTA has a real local target');
    }
  }
  const news=Object.values(first[3].nodes).find(node=>node.type==='schedule');
  assert.equal(news.props.schedule.mode,'next');assert.equal(news.props.schedule.limit,1);
  assert.deepEqual(news.dataBindings.schedule,{source:'schedule_items',version:1});
  assert.ok(Object.values(first[1].nodes).some(node=>node.type==='tabs'&&node.props.items.length===3));
  assert.equal(Object.values(first[2].nodes).filter(node=>node.interactions?.length).length,3);
  const document=createDocument(createPage(),{modern:true});document.siteId='fixture-streamer-library';
  const state=createEditorState(document);
  for(const id of ids){
    execute(state,{type:'block.insert',payload:{templateId:id}});
    const snapshot=captureEditorBlock(state.document,state.selection.primaryId);
    assert.doesNotThrow(()=>validateLibrarySnapshot(snapshot,state.document.siteId),id+' is also compatible with the versioned site-owned library');
  }
  assert.doesNotThrow(()=>validatePageForPublication(state.document.pages[state.document.activePageId]));
});

test('all five streamer sections insert, undo, save, publish, and render their responsive interactive content',async t=>{
  const initial=createDocument(createPage({id:'streamer-templates-page',name:'Alkotói szekciók',slug:'streamer-sections'}),{modern:true});
  initial.siteId='fixture-streamer-sections';
  const pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
  let draft=structuredClone(initial),published=structuredClone(initial),revision=1;
  const writes=[],scheduleQueries=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'streamer-sections',title:'Alkotói szekciók',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'streamer-sections',title:'Alkotói szekciók',description:'',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/schedule'){
      scheduleQueries.push({mode:url.searchParams.get('mode'),limit:url.searchParams.get('limit')});
      return json({ok:true,data:[{id:'schedule-test-entry',title:'Menetrend szolgáltatás tesztadata',platform:'Twitch',startsAt:'2030-10-21T16:00:00Z',status:'scheduled'}]});
    }
    if(url.pathname==='/api/admin/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',displayName:'Teszt',role:'admin',email:'editor@example.test'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Szekció teszt'}});
    const asset=url.pathname==='/p/streamer-sections'?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+asset);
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
  const blockIds=[],gridIds=[];
  await editor.goto(base+'/editor-v2/index.html');
  for(const [index,id] of ids.entries()){
    await layer(rootId);await editor.locator('.rail-btn[data-tab="elements"]').click();await editor.locator('#elementSearch').fill(id);
    const item=editor.locator(`[data-editor-block-template="${id}"]`);
    assert.equal(await item.isEnabled(),true,id+' is exposed by the real palette');await item.click();
    const inserted=await selectedId(),node=canvasNode(inserted);blockIds.push(inserted);
    await node.waitFor();assert.ok((await node.innerText()).includes(headlines[index]));
    const gridId=await node.evaluate(el=>Array.from(el.querySelectorAll('.node')).find(child=>getComputedStyle(child).display==='grid')?.dataset.nodeId);
    assert.ok(gridId,id+' is an actual grid');gridIds.push(gridId);
    assert.equal(await columns(canvasNode(gridId)),id==='community-guide'?3:2);
  }
  const lastId=blockIds.at(-1),last=canvasNode(lastId);
  await editor.locator('#undo').click();await last.waitFor({state:'detached'});
  await editor.locator('#redo').click();await last.waitFor({state:'attached'});
  assert.equal(await selectedId(),lastId,'one redo restores the entire section with the same model IDs');
  await editor.locator('.canvas-device-btn[data-device="tablet"]').click();
  for(const id of gridIds)assert.equal(await columns(canvasNode(id)),2);
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  for(const id of gridIds)assert.equal(await columns(canvasNode(id)),1);
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  assert.equal(writes.length,0,'insertion and undo did not persist or publish');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false);
  assert.doesNotThrow(()=>assertValidEditorDocument(draft));assert.doesNotThrow(()=>validatePageForPublication(draft.pages[pageId]));
  assert.deepEqual(blockIds.map(id=>draft.pages[pageId].nodes[id].metadata.blockTemplateId),ids);
  await viewer.goto(base+'/p/streamer-sections');await viewer.waitForFunction(()=>document.querySelector('#page-title').textContent==='Alkotói szekciók');
  for(const id of blockIds)assert.equal(await publishedNode(id).count(),0,'Save does not publish');
  await editor.reload();for(const id of blockIds)await canvasNode(id).waitFor();
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true);
  await viewer.reload();
  for(const [index,id] of blockIds.entries()){
    const block=publishedNode(id);await block.waitFor();
    assert.equal(await block.locator('h2').first().textContent(),headlines[index]);
    assert.equal(await columns(publishedNode(gridIds[index])),index===2?3:2);
    assert.equal(await block.locator('img,iframe,video').count(),0,'no invented media');
    for(const button of await block.locator('[data-page-action="scroll-to"]').all()){
      const target=await button.getAttribute('data-page-action-target');
      assert.equal(await block.locator(`[data-node-id="${target}"]`).count(),1);
    }
  }
  const highlights=publishedNode(blockIds[1]),tabs=highlights.getByRole('tab');
  assert.equal(await tabs.count(),3);await tabs.first().focus();await tabs.first().press('ArrowRight');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
  assert.match(await highlights.getByRole('tabpanel').innerText(),/A hosszabb videós tartalmak/);
  const guide=publishedNode(blockIds[2]);await guide.getByRole('button',{name:'Csatlakozás',exact:true}).click();
  const news=publishedNode(blockIds[3]);await news.getByText('Menetrend szolgáltatás tesztadata',{exact:true}).waitFor();
  assert.ok(scheduleQueries.some(query=>query.mode==='next'&&query.limit==='1'),'the dynamic next block reads the real domain route');
  const brief=publishedNode(blockIds[4]);assert.equal(await brief.locator('ol li').count(),4);
  await viewer.setViewportSize({width:820,height:900});await viewer.waitForFunction(id=>getComputedStyle(document.querySelector(`[data-node-id="${id}"]`)).gridTemplateColumns.split(/\s+/).length===2,gridIds[2]);
  for(const id of gridIds)assert.equal(await columns(publishedNode(id)),2);
  await viewer.setViewportSize({width:390,height:900});await viewer.waitForFunction(id=>getComputedStyle(document.querySelector(`[data-node-id="${id}"]`)).gridTemplateColumns.split(/\s+/).length===1,gridIds[0]);
  for(const id of gridIds)assert.equal(await columns(publishedNode(id)),1);
  for(const id of blockIds)assert.ok(await publishedNode(id).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile section has no horizontal clipping');
  assert.deepEqual(errors,[]);
});
