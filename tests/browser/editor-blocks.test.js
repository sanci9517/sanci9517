import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const publicDir=resolve(import.meta.dirname,'../../public');

test('searchable creator blocks, responsive editable children, session copies, undo and distinct public publication',async t=>{
  const initial=createDocument(createPage({id:'block-page',name:'Blokkok',slug:'blocks'}),{modern:true});
  initial.siteId='fixture-site-blocks';
  const pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
  let draft=structuredClone(initial),published=structuredClone(initial),revision=1;
  const writes=[],scheduleQueries=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[
      {id:pageId,slug:'blocks',title:'Blokkok',content:draft,revision,isPublished:true}
    ]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);writes.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'blocks',title:'Blokkok',description:'',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/schedule'){
      scheduleQueries.push(url.searchParams.get('mode'));
      return json({ok:true,data:[{id:'scheduled-fixture',title:'Valódi menetrend-forrás próbája',platform:'Twitch',startsAt:'2030-10-21T16:00:00Z',status:'scheduled'}]});
    }
    if(url.pathname==='/api/admin/schedule')return json({ok:true,data:[]});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Blokk teszt'}});
    const asset=url.pathname==='/p/blocks'?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+asset);
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port,
    editor=await browser.newPage({viewport:{width:1366,height:900}}),
    viewer=await browser.newPage({viewport:{width:1366,height:900}}),
    errors=[];
  editor.setDefaultTimeout(15000);viewer.setDefaultTimeout(15000);
  editor.on('pageerror',error=>errors.push(error.message));viewer.on('pageerror',error=>errors.push(error.message));
  const layer=async id=>{
    await editor.locator('.rail-btn[data-tab="layers"]').click();
    await editor.locator(`#layersTree .layer-row[data-node-id="${id}"]`).click();
  };
  const search=async query=>{
    await editor.locator('.rail-btn[data-tab="elements"]').click();
    await editor.locator('#elementSearch').fill(query);
  };
  const selectedId=async()=>(await editor.locator('#selection').textContent()).replace('Kijelölés: ','').trim();
  const canvasNode=id=>editor.locator(`#canvas .node[data-node-id="${id}"]`);
  async function insertBlock(templateId){
    await search(templateId);
    const button=editor.locator(`[data-editor-block-template="${templateId}"]`);
    await button.click();
    assert.match(await editor.locator('#elementPaletteStatus').textContent(),/piszkozat/);
    const id=await selectedId();
    await canvasNode(id).waitFor({state:'attached'});
    return id;
  }
  await editor.goto(base+'/editor-v2/index.html');
  await layer(rootId);
  await search('creator-hero');
  assert.equal(await editor.locator('#editorBlockLibrary [data-editor-block-template]').count(),1,'search exposes only the matching curated section');
  const heroId=await insertBlock('creator-hero'),hero=canvasNode(heroId);
  assert.match(await hero.innerText(),/Játék\. Élmény\. Közösség\./);
  assert.equal(await hero.getAttribute('data-content-type'),'component');
  const title=hero.locator('.node[data-content-type="heading"]').first();
  const titleId=await title.getAttribute('data-node-id');
  const fontSize=locator=>locator.evaluate(el=>getComputedStyle(el).fontSize);
  const grid=hero.locator('.node').first();
  const gridId=await grid.getAttribute('data-node-id');
  const columns=locator=>locator.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(/\s+/).length);
  assert.equal(await columns(grid),2,'desktop hero is an actual 2-column grid');
  assert.equal(await fontSize(title),'62px','desktop hero heading uses the desktop responsive size');
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  assert.equal(await columns(grid),1,'mobile editor resolves the responsive single-column override');
  assert.equal(await fontSize(title),'36px','mobile canvas uses the same fixed breakpoint typography as the public renderer');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();

  await search('custom');
  const capture=editor.locator('[data-capture-editor-block]'),customInsert=editor.locator('#editorBlockLibrary [data-insert-custom-block]');
  assert.equal(await customInsert.isDisabled(),true,'no selection snapshot is silently invented');
  assert.equal(await capture.isEnabled(),true);
  await capture.click();
  assert.match(await editor.locator('#elementPaletteStatus').textContent(),/elmentve ebben a munkamenetben/);
  await layer(titleId);
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
  await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Egyedi nyitóblokk');
  assert.match(await hero.innerText(),/Egyedi nyitóblokk/);

  await layer(rootId);await search('custom');
  await customInsert.click();
  const customId=await selectedId(),custom=canvasNode(customId);
  assert.equal(await custom.getAttribute('data-content-type'),'custom');
  assert.match(await custom.innerText(),/Játék\. Élmény\. Közösség\./,'captured subtree is independent from later source edits');
  assert.doesNotMatch(await custom.innerText(),/Egyedi nyitóblokk/);
  await editor.locator('#undo').click();
  await custom.waitFor({state:'detached'});
  assert.equal(await custom.count(),0,'one Undo removes the entire detached custom tree');
  await editor.locator('#redo').click();
  await custom.waitFor({state:'attached'});
  assert.equal(await custom.count(),1,'Redo restores the same model IDs');

  await layer(rootId);
  const scheduleId=await insertBlock('schedule-board');
  await layer(rootId);
  const faqId=await insertBlock('creator-faq');
  assert.match(await canvasNode(faqId).innerText(),/Gyakori kérdések/);
  assert.equal(writes.length,0,'template insertion, capture, edits and undo stay draft-local');

  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(writes.length,1);assert.equal(writes[0].publish,false);
  const saved=draft.pages[pageId].nodes;
  assert.equal(saved[heroId].metadata.detachedBlockVersion,1);
  assert.equal(saved[heroId].metadata.blockTemplateId,'creator-hero');
  assert.equal(saved[customId].metadata.blockKind,'selection');
  const schedule=saved[saved[scheduleId].children.find(id=>saved[id].type==='schedule')];
  assert.deepEqual(schedule.dataBindings.schedule,{source:'schedule_items',version:1});
  const originals=new Set(saved[heroId].children);
  assert.ok(saved[customId].children.every(id=>!originals.has(id)));
  assert.equal(published.pages[pageId].nodes[heroId],undefined);
  await viewer.goto(base+'/p/blocks');
  await viewer.waitForFunction(()=>document.querySelector('#page-title')?.textContent==='Blokkok');
  assert.equal(await viewer.locator(`[data-node-id="${heroId}"]`).count(),0,'Save does not change public HTML');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(writes.length,2);assert.equal(writes[1].publish,true);
  await viewer.reload();
  const publicHero=viewer.locator(`.visual-editor-node[data-node-id="${heroId}"]`);
  await publicHero.waitFor();
  assert.match(await publicHero.innerText(),/Egyedi nyitóblokk/);
  assert.match(await viewer.locator(`.visual-editor-node[data-node-id="${customId}"]`).innerText(),/Játék\. Élmény\. Közösség\./);
  const publicGrid=viewer.locator(`.visual-editor-node[data-node-id="${gridId}"]`);
  assert.equal(await columns(publicGrid),2,'published desktop grid matches the canvas');
  const publicTitle=viewer.locator(`[data-node-id="${titleId}"]`);
  assert.equal(await fontSize(publicTitle),'62px','published desktop heading matches the canvas font size');
  const cta=publicHero.getByRole('button',{name:'Ismerd meg a közösségi teret'});
  assert.equal(await cta.getAttribute('data-page-action'),'scroll-to');
  const targetId=await cta.getAttribute('data-page-action-target');
  assert.equal(await publicHero.locator(`[data-node-id="${targetId}"]`).count(),1,'CTA has a genuine internal target');
  await cta.click();
  const accordion=viewer.locator(`[data-node-id="${faqId}"] .creator-accordion`);
  const summary=accordion.locator('summary').first();
  assert.equal(await accordion.locator('details[open]').count(),0);
  await summary.press('Enter');
  assert.equal(await accordion.locator('details[open]').count(),1,'the published FAQ works by keyboard');
  await viewer.locator('.visual-schedule-title').filter({hasText:'Valódi menetrend-forrás próbája'}).waitFor();
  assert.ok(scheduleQueries.includes('upcoming'),'the block fetches actual schedule domain data');
  await viewer.setViewportSize({width:390,height:844});
  await viewer.waitForFunction(id=>getComputedStyle(document.querySelector(`[data-node-id="${id}"]`)).gridTemplateColumns.split(/\s+/).length===1,gridId);
  assert.equal(await columns(publicGrid),1,'published mobile grid matches the canvas');
  assert.equal(await fontSize(publicTitle),'36px','published mobile heading matches the canvas font size');

  await editor.reload();
  await search('custom');
  assert.equal(await customInsert.isDisabled(),true,'the capture library is intentionally session-only, not a synced component registry');
  assert.equal(await canvasNode(customId).count(),1,'the inserted copy is ordinary persisted Page Model content');
  assert.deepEqual(errors,[]);
});
