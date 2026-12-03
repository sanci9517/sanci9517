import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';

test('public responsive redraw preserves exact-snapshot component state, validates carousel actions, and keeps authored motion styles',async t=>{
  const state=createEditorState(createDocument()),model=activePage(state),rootId=model.rootId;
  const add=(type,patch,style={})=>{
    execute(state,{type:'element.add',payload:{type,parentId:rootId,name:type,style}});
    const id=state.selection.primaryId;
    execute(state,{type:'content.properties.set',payload:{nodeId:id,patch}});
    return id;
  };
  const button=add('button',{text:'Harmadik dia',href:''});
  const focusButton=add('button',{text:'Második dia',href:''});
  const timerButton=add('button',{text:'Időzített fül',href:''});
  const timerTabs=add('tabs',{items:[{title:'Időzített első',text:'Első lap'},{title:'Időzített második',text:'Második lap'}]});
  const tabs=add('tabs',{items:[{title:'Első',text:'Első lap'},{title:'Második',text:'Második lap'}]});
  const accordion=add('accordion',{items:[{title:'Első rész',text:'Első rész szövege'},{title:'Második rész',text:'Második rész szövege'}],singleOpen:true,openFirst:true});
  const hiddenAccordion=add('accordion',{items:[{title:'Rejtett első',text:'Első'},{title:'Rejtett második',text:'Második'}],singleOpen:true,openFirst:true});
  execute(state,{type:'element.visibility.set',payload:{nodeId:hiddenAccordion,device:'mobile',visible:false}});
  const carousel=add('carousel',{slidePicker:true,wrapNavigation:false,items:[{src:'/first.jpg',alt:'Első'},{src:'/second.jpg',alt:'Második'},{src:'/third.jpg',alt:'Harmadik'}]},{width:'100%'});
  const table=add('table',{header:true,rowHeader:true,sortable:true,rows:[['Név','Pont'],['A','10'],['B','2']]});
  const modal=add('modal',{});
  const heading=add('heading',{text:'Mozgó címsor',level:'2'},{opacity:'0.65',scale:'1.2',rotate:'8deg',animationName:'sanci-entry-rise',animationDelay:'240ms',animationDuration:'180ms'});
  const pageModel=activePage(state);
  pageModel.nodes[button].interactions=[{schemaVersion:1,event:'click',action:'select-carousel-slide',targetId:carousel,itemIndex:2}];
  pageModel.nodes[timerButton].interactions=[{schemaVersion:1,event:'timer',action:'select-tab',targetId:timerTabs,itemIndex:1,delayMs:3000}];
  pageModel.nodes[focusButton].interactions=[{schemaVersion:1,event:'focus',action:'select-carousel-slide',targetId:carousel,itemIndex:1}];
  let published=structuredClone(pageModel),requests=0;
  const publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(data))};
    if(url.pathname==='/api/public/pages'){requests++;return json({ok:true,data:{id:model.id,slug:'runtime',title:'Runtime',content:published}})}
    if(url.pathname==='/api/public/presentation')return json({ok:true,data:{tokens:{}}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(publicRoot,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
    if(!file.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(async()=>{server.closeAllConnections();await browser.close();await new Promise(done=>server.close(done))});
  const viewer=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  viewer.on('pageerror',error=>errors.push(error.message));viewer.setDefaultTimeout(10000);
  const node=id=>viewer.locator(`[data-node-id="${id}"]`);
  await viewer.goto(`http://127.0.0.1:${server.address().port}/p/runtime`);
  await node(heading).waitFor({state:'attached'});
  assert.equal(await node(heading).evaluate(el=>getComputedStyle(el).animationDelay),'0.24s');
  await node(heading).evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
  const appearance=()=>node(heading).evaluate(el=>({opacity:getComputedStyle(el).opacity,scale:getComputedStyle(el).scale,rotate:getComputedStyle(el).rotate}));
  assert.deepEqual(await appearance(),{opacity:'0.65',scale:'1.2',rotate:'8deg'},'finished animation keeps the authored visual style');
  await viewer.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await appearance(),{opacity:'0.65',scale:'1.2',rotate:'8deg'},'reduced motion keeps the same authored style');
  assert.equal(await node(heading).evaluate(el=>getComputedStyle(el).animationName),'none');
  const status=node(carousel).locator('[data-carousel-status]');
  await node(focusButton).focus();await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [data-carousel-status]`)?.textContent==='2 / 3',carousel);
  await node(button).click();await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [data-carousel-status]`)?.textContent==='3 / 3',carousel);
  assert.equal(await node(carousel).getByRole('combobox').inputValue(),'2');
  await node(tabs).getByRole('tab',{name:'Második'}).click();
  assert.equal(new URL(viewer.url()).searchParams.get('creator-tab'),tabs+':1');
  await node(accordion).locator('summary').nth(1).click();
  await node(hiddenAccordion).locator('summary').nth(1).click();
  await node(table).getByRole('button',{name:'Rendezés: Pont'}).click();
  const assertCurrent=async()=>{
    assert.equal(await node(tabs).getByRole('tab',{name:'Második'}).getAttribute('aria-selected'),'true');
    assert.equal(await node(accordion).locator('details').nth(1).getAttribute('open'),'');
    assert.equal(await node(accordion).locator('details').first().getAttribute('open'),null);
    assert.deepEqual(await node(table).locator('tbody th').allTextContents(),['B','A']);
    assert.equal(await status.textContent(),'3 / 3');
    assert.ok(await node(carousel).locator('.creator-carousel').evaluate(track=>{
      const last=track.querySelector('figure:last-child'),bounds=track.getBoundingClientRect();
      return Math.abs(last.getBoundingClientRect().left-bounds.left)<2;
    }),'the actual viewport aligns with the selected slide after resizing');

    assert.equal(await node(carousel).getByRole('combobox').inputValue(),'2');
    assert.equal(await node(carousel).locator('[data-carousel-step="1"]').getAttribute('aria-disabled'),'true');
  };
  await assertCurrent();
  // Observe actual replaced geometry rather than a race with the async fetch.
  await node(table).evaluate(el=>el.dataset.preResize='true');
  await viewer.setViewportSize({width:390,height:844});
  await viewer.waitForFunction(id=>{const el=document.querySelector(`[data-node-id="${id}"]`);return el&&!el.dataset.preResize},table);
  assert.ok(requests>=2);
  assert.equal(await node(hiddenAccordion).count(),0);
  await assertCurrent();
  await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [role="tab"][aria-selected="true"]`)?.textContent==='Időzített második',timerTabs,{timeout:5000});
  assert.equal(new URL(viewer.url()).searchParams.getAll('creator-tab').some(entry=>entry.startsWith(timerTabs+':')),false,'resizing preserves but never writes an automatic timer result');
  await node(table).evaluate(el=>el.dataset.preResize='true');
  await viewer.setViewportSize({width:1280,height:800});
  await viewer.waitForFunction(id=>{const el=document.querySelector(`[data-node-id="${id}"]`);return el&&!el.dataset.preResize},table);
  assert.equal(await node(hiddenAccordion).locator('details').nth(1).getAttribute('open'),'','device-hidden components restore their previous exact-snapshot state when shown again');
  await assertCurrent();
  await node(carousel).getByRole('combobox').selectOption('0');
  await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [data-carousel-status]`)?.textContent==='1 / 3',carousel);
  const dialog=node(modal).locator('dialog');
  await node(modal).locator('[data-creator-modal-open]').press('Enter');assert.equal(await dialog.getAttribute('open'),'','new modal host activates on redraw');
  await dialog.locator('[data-creator-modal-close]').click();
  // A new publication must never inherit the old component DOM state.
  published.nodes[tabs].props.items[0].text='Új publikált tartalom';
  await node(table).evaluate(el=>el.dataset.preResize='true');
  await viewer.setViewportSize({width:390,height:844});
  await viewer.waitForFunction(id=>{const el=document.querySelector(`[data-node-id="${id}"]`);return el&&!el.dataset.preResize},table);
  await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] [role="tab"][aria-selected="true"]`)?.textContent==='Második',tabs);
  assert.equal(await node(tabs).getByRole('tabpanel').textContent(),'Második lap','URL-backed tab deep link survives new publication');
  assert.deepEqual(await node(table).locator('tbody th').allTextContents(),['A','B'],'changed publication never reuses the old sorted state');
  assert.deepEqual(errors,[]);
});
